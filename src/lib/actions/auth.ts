"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { isMailConfigured, sendCodeRequestEmail, sendSignupCodeEmail, sendWelcomeEmail } from "@/lib/brevo";
import { getViewer, homeFor, isPending, isStaff, requireMember } from "@/lib/dal";
import { revokeAdminMagicSessions } from "@/lib/admin-auth";
import { env, isSupabaseConfigured } from "@/lib/env";
import { GENERIC_ERROR, dbMessage } from "@/lib/errors";
import { botCheck, clientIp, rateLimit, safeNext, strictRateLimit, verifyTurnstile } from "@/lib/security";
import { fingerprint } from "@/lib/ip";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { activationSchema, cleanText, codeSchema, emailSchema, fieldErrors, loginSchema, passwordSchema, registerSchema } from "@/lib/validation";

const TOO_MANY = "Trop de tentatives. Patiente quelques minutes avant de réessayer.";
const ROBOT = "La vérification anti-robot a échoué. Recharge la page et réessaie.";
const NOT_READY = "La plateforme n’est pas encore reliée à sa base de données.";

const pick = (form: FormData, keys: string[]) =>
  Object.fromEntries(keys.map((k) => [k, typeof form.get(k) === "string" ? (form.get(k) as string) : ""]));

const IDENTITY = ["code", "first_name", "last_name", "whatsapp", "country", "city", "institution"];

/**
 * « J'ai un code » ou « Je n'ai pas de code » : la personne doit le dire. Sans
 * code, ce qui traînerait dans le champ est ignoré. Renvoie le message d'erreur
 * à afficher, ou null si le choix est cohérent.
 */
function codeChoiceError(form: FormData): string | null {
  const choice = form.get("has_code");
  if (choice === "no") {
    form.set("code", "");
    return null;
  }
  if (choice !== "yes") return "Indique si tu as un code d’accès.";
  return String(form.get("code") ?? "").trim() ? null : "Saisis ton code d’accès.";
}

// ---------------------------------------------------------------------------
// Inscription par adresse mail, avec ou sans code d'accès, en deux étapes :
//   1. registerAction vérifie le formulaire et envoie un code à l'adresse saisie ;
//   2. confirmRegistrationAction vérifie ce code, puis crée le profil et prend la place.
// Personne ne peut donc ouvrir un compte avec l'adresse de quelqu'un d'autre.
// Sans code d'accès, le compte est créé « non activé » : il parcourt la
// plateforme, et redeemCodeAction lui ouvrira les droits plus tard.
// ---------------------------------------------------------------------------
const CODE_NOT_SENT = "Le code de vérification n’a pas pu être envoyé. Vérifie l’adresse mail et réessaie dans un instant.";

/**
 * « Je suis élève ou étudiant » : établissement, niveau et filière sont réunis
 * dans le champ « institution » du profil (« Lycée X · Terminale · Série D »).
 * Case décochée : le champ est vidé, quoi que contienne le formulaire.
 */
// 150 + 60 + 100 et deux séparateurs : tient dans les 320 caractères du profil.
const STUDENT = { school: 150, level: 60, field: 100 } as const;

function studentErrors(form: FormData): Record<string, string> {
  if (form.get("is_student") !== "on") {
    form.set("institution", "");
    return {};
  }
  const read = (key: keyof typeof STUDENT) => cleanText(String(form.get(key) ?? "")).replace(/\s+/g, " ").trim();
  const school = read("school");
  const level = read("level");
  const field = read("field");
  const errors: Record<string, string> = {};
  if (!school) errors.school = "Indique ton établissement.";
  else if (school.length > STUDENT.school) errors.school = `${STUDENT.school} caractères au plus.`;
  if (!level) errors.level = "Indique ton niveau.";
  else if (level.length > STUDENT.level) errors.level = `${STUDENT.level} caractères au plus.`;
  if (field.length > STUDENT.field) errors.field = `${STUDENT.field} caractères au plus.`;
  form.set("institution", [school, level, field].filter(Boolean).join(" · "));
  return errors;
}

const studentValues = (form: FormData): Record<string, string> =>
  form.get("is_student") === "on"
    ? { is_student: "on", school: String(form.get("school") ?? ""), level: String(form.get("level") ?? ""), field: String(form.get("field") ?? "") }
    : {};

export async function registerAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: NOT_READY };
  const blocked = await botCheck(form, "register");
  if (blocked) return { ok: false, message: blocked };
  if (!(await verifyTurnstile(form.get("cf-turnstile-response")))) return { ok: false, message: ROBOT };
  if (!(await rateLimit("register", 8, 3600))) return { ok: false, message: TOO_MANY };

  const choiceError = codeChoiceError(form);
  const student = studentErrors(form);
  const parsed = registerSchema.safeParse(pick(form, [...IDENTITY, "email", "password"]));
  if (!parsed.success || choiceError || Object.keys(student).length > 0) {
    return { ok: false, fields: { ...(parsed.success ? {} : fieldErrors(parsed.error)), ...student, ...(choiceError ? { code: choiceError } : {}) } };
  }
  const v = parsed.data;
  if (!isMailConfigured()) {
    console.error("Registration is unavailable: the verification code cannot be sent because Brevo is not configured.");
    return { ok: false, message: "L’inscription est momentanément indisponible. Réessaie plus tard." };
  }
  const admin = createAdminClient();

  // 1. Le code d'accès d'abord, s'il y en a un : un mauvais code n'envoie jamais de mail.
  if (v.code) {
    const { data: codeState, error: codeError } = await admin.rpc("check_access_code", { p_code: v.code });
    if (codeError) return { ok: false, message: GENERIC_ERROR };
    if (codeState !== "OK") return { ok: false, fields: { code: dbMessage({ message: String(codeState) }) } };
  }

  // 2. L'adresse est-elle déjà prise ?
  const { data: found, error: findError } = await admin.rpc("find_auth_user", { p_email: v.email });
  if (findError) return { ok: false, message: GENERIC_ERROR };
  const existing = Array.isArray(found) ? found[0] : null;
  if (existing?.has_profile) {
    return { ok: false, fields: { email: "Un compte existe déjà avec cette adresse mail. Connecte-toi." } };
  }
  if (existing?.confirmed) {
    return { ok: false, fields: { email: "Cette adresse est déjà reliée à une connexion Google. Clique sur « Continuer avec Google » pour activer ton compte." } };
  }
  // Pas plus de quelques codes par heure vers une même adresse.
  if (!(await rateLimit("register-code-email", 4, 3600, v.email))) return { ok: false, message: TOO_MANY };
  // Tentative précédente jamais confirmée : on repart d'un compte neuf.
  if (existing) await admin.auth.admin.deleteUser(existing.id);

  // 3. Compte d'authentification non confirmé (mot de passe haché par Supabase,
  //    jamais stocké chez nous) et son code de vérification.
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: "signup", email: v.email, password: v.password });
  const otp = link?.properties?.email_otp;
  if (linkError || !link?.user || !otp) {
    console.error("Could not prepare the registration verification code.", linkError ? { status: linkError.status, code: linkError.code } : "no code returned");
    return { ok: false, message: GENERIC_ERROR };
  }

  if (!(await sendSignupCodeEmail(v.email, v.first_name, otp))) {
    await admin.auth.admin.deleteUser(link.user.id);
    return { ok: false, message: CODE_NOT_SENT };
  }

  // Le mot de passe ne repart pas vers le navigateur : le code suffira à ouvrir la session.
  return {
    ok: true,
    needsCode: true,
    values: {
      email: v.email, code: v.code, first_name: v.first_name, last_name: v.last_name,
      whatsapp: v.whatsapp, country: v.country, city: v.city, institution: v.institution,
      ...studentValues(form),
    },
  };
}

export async function confirmRegistrationAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: NOT_READY };
  const blocked = await botCheck(form, "register-verify");
  if (blocked) return { ok: false, message: blocked };
  if (!(await rateLimit("register-verify", 15, 3600))) return { ok: false, message: TOO_MANY };

  const parsed = activationSchema.extend({ email: emailSchema }).safeParse(pick(form, [...IDENTITY, "email"]));
  if (!parsed.success) return { ok: false, message: "Ces informations ne sont plus valides. Recommence l’inscription." };
  const v = parsed.data;
  const token = String(form.get("token") ?? "").replace(/\D/g, "");
  if (token.length < 6 || token.length > 10) return { ok: false, fields: { token: "Saisis le code reçu par mail." } };

  // Un code à six chiffres se devine en un million d'essais : on les plafonne par adresse.
  if (!(await strictRateLimit("register-verify-email", 6, 3600, v.email))) return { ok: false, message: TOO_MANY };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ email: v.email, token, type: "signup" });
  if (error || !data.user) return { ok: false, fields: { token: "Ce code est incorrect ou a expiré. Recommence pour en recevoir un nouveau." } };
  const userId = data.user.id;

  // Le profil + la place, dans une seule transaction verrouillée.
  const admin = createAdminClient();
  const { error: registerError } = await admin.rpc("register_participant", {
    p_user_id: userId,
    p_email: v.email,
    p_code: v.code,
    p_first_name: v.first_name,
    p_last_name: v.last_name,
    p_whatsapp: v.whatsapp,
    p_country: v.country,
    p_city: v.city,
    p_institution: v.institution,
  });
  if (registerError) {
    // Rien ne reste si la dernière place vient de partir.
    await supabase.auth.signOut({ scope: "local" });
    await admin.auth.admin.deleteUser(userId);
    return { ok: false, message: `${dbMessage(registerError)} Recommence l’inscription.` };
  }
  const { error: verifiedError } = await admin.from("profiles").update({ email_verified: true }).eq("id", userId);
  if (verifiedError) console.error("Could not mark the email as verified after registration.", verifiedError);

  if (v.code) after(() => sendWelcomeEmail(v.email, v.first_name));
  redirect("/bienvenue");
}

// ---------------------------------------------------------------------------
// Connexion
// ---------------------------------------------------------------------------
export async function loginAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: NOT_READY };
  const blocked = await botCheck(form, "login");
  if (blocked) return { ok: false, message: blocked };
  if (!(await verifyTurnstile(form.get("cf-turnstile-response")))) return { ok: false, message: ROBOT };
  if (!(await rateLimit("login", 12, 600))) return { ok: false, message: TOO_MANY };

  const parsed = loginSchema.safeParse(pick(form, ["email", "password"]));
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };

  // Frein supplémentaire par adresse visée, quelle que soit l'IP.
  if (!(await rateLimit("login-email", 10, 900, parsed.data.email))) return { ok: false, message: TOO_MANY };

  if (!env.supabaseServiceKey) {
    console.error("Password login is unavailable because SUPABASE_SERVICE_ROLE_KEY is missing.");
    return { ok: false, message: NOT_READY };
  }
  const admin = createAdminClient();
  const { data: staff, error: staffError } = await admin
    .from("profiles")
    .select("id")
    .eq("email", parsed.data.email)
    .in("role", ["admin", "super_admin"])
    .maybeSingle();
  if (staffError) {
    console.error("Password login could not verify the account role.", staffError);
    return { ok: false, message: GENERIC_ERROR };
  }
  if (staff) {
    const { error: auditError } = await admin.rpc("write_audit", {
      p_actor: staff.id,
      p_action: "security.admin_password_login_blocked",
      p_target: staff.id,
      p_meta: { ip_hash: fingerprint(await clientIp()) },
    });
    if (auditError) console.error("Blocked admin password login could not be audited.", auditError);
    return { ok: false, message: "Adresse mail ou mot de passe incorrect." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (/banned/i.test(error.message)) return { ok: false, message: "Ce compte est suspendu. Contacte l’équipe TRANSFORMATION 360." };
    // Message volontairement identique que l'adresse existe ou non.
    return { ok: false, message: "Adresse mail ou mot de passe incorrect." };
  }

  const next = safeNext(form.get("next"), "");
  const viewer = await getViewer();
  if (viewer?.profile && isStaff(viewer.profile.role)) {
    await supabase.auth.signOut({ scope: "local" });
    return { ok: false, message: "Adresse mail ou mot de passe incorrect." };
  }
  const home = homeFor(viewer);
  redirect(next && home !== "/suspendu" && home !== "/activation" ? next : home);
}

export async function googleAction(form: FormData) {
  if (!isSupabaseConfigured()) redirect("/connexion?erreur=config");
  const next = safeNext(form.get("next"), "");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${env.siteUrl}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}`,
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) redirect("/connexion?erreur=google");
  redirect(data.url);
}

// ---------------------------------------------------------------------------
// Fin d'inscription après une première connexion Google (code facultatif)
// ---------------------------------------------------------------------------
export async function activateAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const viewer = await getViewer();
  if (!viewer) redirect("/connexion");
  if (viewer.profile) redirect(homeFor(viewer));
  const blocked = await botCheck(form, "activate");
  if (blocked) return { ok: false, message: blocked };
  if (!(await rateLimit("activate", 8, 3600))) return { ok: false, message: TOO_MANY };

  const choiceError = codeChoiceError(form);
  const student = studentErrors(form);
  const parsed = activationSchema.safeParse(pick(form, IDENTITY));
  if (!parsed.success || choiceError || Object.keys(student).length > 0) {
    return { ok: false, fields: { ...(parsed.success ? {} : fieldErrors(parsed.error)), ...student, ...(choiceError ? { code: choiceError } : {}) } };
  }
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("activate_account", {
    p_code: v.code,
    p_first_name: v.first_name,
    p_last_name: v.last_name,
    p_whatsapp: v.whatsapp,
    p_country: v.country,
    p_city: v.city,
    p_institution: v.institution,
  });
  if (error) {
    const message = dbMessage(error);
    return error.message.includes("CODE_") ? { ok: false, fields: { code: message } } : { ok: false, message };
  }
  if (v.code) after(() => sendWelcomeEmail(viewer.email, v.first_name));
  redirect("/bienvenue");
}

// ---------------------------------------------------------------------------
// Activation d'un compte créé sans code : le code ouvre toutes les fonctionnalités
// ---------------------------------------------------------------------------
export async function redeemCodeAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const viewer = await requireMember();
  if (!isPending(viewer.profile)) redirect(homeFor(viewer));
  const blocked = await botCheck(form, "redeem-code");
  if (blocked) return { ok: false, message: blocked };

  const parsed = codeSchema.safeParse(form.get("code"));
  if (!parsed.success) return { ok: false, fields: { code: "Saisis le code reçu pendant ta formation." } };

  // Un compte gratuit ne doit pas servir à deviner les codes : peu d'essais, par
  // compte comme par adresse IP, et refus si le compteur est injoignable.
  if (!(await strictRateLimit("redeem-code", 6, 3600, viewer.userId)) || !(await strictRateLimit("redeem-code-ip", 12, 3600))) {
    return { ok: false, message: TOO_MANY };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("redeem_access_code", { p_code: parsed.data });
  if (error) {
    const message = dbMessage(error);
    return error.message.includes("CODE_") ? { ok: false, fields: { code: message } } : { ok: false, message };
  }
  after(() => sendWelcomeEmail(viewer.profile.email, viewer.profile.first_name));
  redirect("/aujourdhui?active=1");
}

/**
 * « Je n'ai pas de code » : la demande est notée sur le compte (l'équipe la voit
 * dans l'administration) et un mail prévient l'équipe.
 */
export async function requestCodeAction(): Promise<ActionResult> {
  const viewer = await requireMember();
  if (!isPending(viewer.profile)) redirect(homeFor(viewer));
  if (!env.supabaseServiceKey) return { ok: false, message: NOT_READY };
  if (!(await strictRateLimit("code-request", 2, 86400, viewer.userId))) {
    return { ok: false, message: "Ta demande a déjà été envoyée. L’équipe te répondra." };
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("profiles")
    .update({ code_requested_at: new Date().toISOString(), code_request_status: null })
    .eq("id", viewer.userId)
    .eq("status", "pending");
  if (error) {
    console.error("Could not record the access code request.", error);
    return { ok: false, message: GENERIC_ERROR };
  }

  // Le mail part avant de répondre, et son résultat est écrit au journal : la
  // demande est de toute façon visible sur le tableau de bord de l'équipe, mais
  // on doit pouvoir vérifier que les administrateurs ont bien été prévenus.
  const p = viewer.profile;
  const person = { id: p.id, name: `${p.first_name} ${p.last_name}`, email: p.email, whatsapp: p.whatsapp, place: [p.city, p.country].filter(Boolean).join(", ") };
  const { data: team, error: teamError } = await admin.from("profiles").select("email").in("role", ["admin", "super_admin"]).eq("status", "active");
  if (teamError) console.error("Could not list the admins to notify about an access code request.", teamError);
  const sent = isMailConfigured() ? await Promise.all((team ?? []).map((member) => sendCodeRequestEmail(member.email, person))) : [];
  const mailed = sent.filter(Boolean).length;
  if (mailed < (team?.length ?? 0) || mailed === 0) {
    console.error("Access code request: some admins could not be emailed.", { admins: team?.length ?? 0, mailed, mailConfigured: isMailConfigured() });
  }
  const { error: auditError } = await admin.rpc("write_audit", {
    p_actor: viewer.userId, p_action: "account.code_request", p_target: viewer.userId, p_meta: { admins: team?.length ?? 0, mailed },
  });
  if (auditError) console.error("Access code request could not be audited.", auditError);
  revalidatePath("/activation");
  return { ok: true, message: "Demande envoyée. L’équipe TRANSFORMATION 360 te contactera." };
}

// ---------------------------------------------------------------------------
// Mot de passe oublié : code à six chiffres envoyé par mail
// ---------------------------------------------------------------------------
export async function requestResetAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: NOT_READY };
  const blocked = await botCheck(form, "reset-request");
  if (blocked) return { ok: false, message: blocked };
  if (!(await verifyTurnstile(form.get("cf-turnstile-response")))) return { ok: false, message: ROBOT };
  if (!(await rateLimit("reset-request", 5, 3600))) return { ok: false, message: TOO_MANY };

  const parsed = emailSchema.safeParse(form.get("email"));
  if (!parsed.success) return { ok: false, fields: { email: "Cette adresse mail n’est pas valide." } };

  if (await rateLimit("reset-email", 3, 3600, parsed.data)) {
    const supabase = await createClient();
    await supabase.auth.resetPasswordForEmail(parsed.data);
  }
  // Réponse identique que le compte existe ou non : on ne révèle rien.
  return { ok: true, message: parsed.data };
}

export async function resetPasswordAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: NOT_READY };
  const blocked = await botCheck(form, "reset-verify");
  if (blocked) return { ok: false, message: blocked };
  if (!(await rateLimit("reset-verify", 10, 3600))) return { ok: false, message: TOO_MANY };

  const email = emailSchema.safeParse(form.get("email"));
  const password = passwordSchema.safeParse(form.get("password"));
  const token = String(form.get("token") ?? "").replace(/\D/g, "");
  if (!email.success) return { ok: false, message: GENERIC_ERROR };
  if (token.length !== 6) return { ok: false, fields: { token: "Le code contient six chiffres." } };
  if (!password.success) return { ok: false, fields: { password: password.error.issues[0].message } };

  // Six chiffres = un million de possibilités : on plafonne les essais par adresse.
  if (!(await rateLimit("reset-verify-email", 6, 3600, email.data))) return { ok: false, message: TOO_MANY };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ email: email.data, token, type: "recovery" });
  if (error || !data.user) return { ok: false, fields: { token: "Ce code est incorrect ou a expiré. Demande un nouveau code." } };

  const { error: updateError } = await supabase.auth.updateUser({ password: password.data });
  if (updateError) return { ok: false, fields: { password: "Ce mot de passe n’est pas accepté. Choisis-en un autre." } };

  // Le code reçu par mail prouve que l'adresse appartient bien à cette personne,
  // et on ferme toutes les autres sessions ouvertes avec l'ancien mot de passe.
  await supabase.auth.signOut({ scope: "others" });
  if (env.supabaseServiceKey) {
    await createAdminClient().from("profiles").update({ email_verified: true }).eq("id", data.user.id);
  }
  redirect(homeFor(await getViewer()));
}

// ---------------------------------------------------------------------------
// Déconnexion et suppression de son propre compte
// ---------------------------------------------------------------------------
export async function logoutAction() {
  if (isSupabaseConfigured()) {
    const viewer = await getViewer();
    if (viewer?.profile && isStaff(viewer.profile.role)) {
      await revokeAdminMagicSessions(viewer.userId);
    }
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/");
}

export async function deleteMyAccountAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  // Un compte non activé peut lui aussi se supprimer.
  const viewer = await requireMember();
  if (String(form.get("confirm") ?? "").trim().toUpperCase() !== "SUPPRIMER") {
    return { ok: false, fields: { confirm: "Écris SUPPRIMER pour confirmer." } };
  }
  const admin = createAdminClient();
  await admin.rpc("write_audit", { p_actor: viewer.userId, p_action: "account.self_delete", p_target: viewer.userId, p_meta: {} });
  // La suppression du compte d'authentification efface tout en cascade.
  const { error } = await admin.auth.admin.deleteUser(viewer.userId);
  if (error) return { ok: false, message: GENERIC_ERROR };
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/?compte=supprime");
}
