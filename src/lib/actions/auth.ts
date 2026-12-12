"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { sendWelcomeEmail } from "@/lib/brevo";
import { getViewer, homeFor, isStaff, requireParticipant } from "@/lib/dal";
import { revokeAdminMagicSessions } from "@/lib/admin-auth";
import { env, isSupabaseConfigured } from "@/lib/env";
import { GENERIC_ERROR, dbMessage } from "@/lib/errors";
import { botCheck, clientIp, rateLimit, safeNext, verifyTurnstile } from "@/lib/security";
import { fingerprint } from "@/lib/ip";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { activationSchema, emailSchema, fieldErrors, loginSchema, passwordSchema, registerSchema } from "@/lib/validation";

const TOO_MANY = "Trop de tentatives. Patiente quelques minutes avant de réessayer.";
const ROBOT = "La vérification anti-robot a échoué. Recharge la page et réessaie.";
const NOT_READY = "La plateforme n’est pas encore reliée à sa base de données.";

const pick = (form: FormData, keys: string[]) =>
  Object.fromEntries(keys.map((k) => [k, typeof form.get(k) === "string" ? (form.get(k) as string) : ""]));

const IDENTITY = ["code", "first_name", "last_name", "whatsapp", "country", "city", "institution"];

// ---------------------------------------------------------------------------
// Inscription par adresse mail + code d'accès
// ---------------------------------------------------------------------------
export async function registerAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: NOT_READY };
  const blocked = await botCheck(form, "register");
  if (blocked) return { ok: false, message: blocked };
  if (!(await verifyTurnstile(form.get("cf-turnstile-response")))) return { ok: false, message: ROBOT };
  if (!(await rateLimit("register", 8, 3600))) return { ok: false, message: TOO_MANY };

  const parsed = registerSchema.safeParse(pick(form, [...IDENTITY, "email", "password"]));
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
  const v = parsed.data;
  const admin = createAdminClient();

  // 1. Le code d'abord : un mauvais code ne crée jamais de compte.
  const { data: codeState, error: codeError } = await admin.rpc("check_access_code", { p_code: v.code });
  if (codeError) return { ok: false, message: GENERIC_ERROR };
  if (codeState !== "OK") return { ok: false, fields: { code: dbMessage({ message: String(codeState) }) } };

  // 2. Le compte d'authentification (mot de passe haché par Supabase, jamais stocké chez nous).
  const create = () =>
    admin.auth.admin.createUser({ email: v.email, password: v.password, email_confirm: true });
  let { data: created, error: createError } = await create();

  if (createError) {
    const { data: found } = await admin.rpc("find_auth_user", { p_email: v.email });
    const existing = Array.isArray(found) ? found[0] : null;
    if (existing?.has_profile) {
      return { ok: false, fields: { email: "Un compte existe déjà avec cette adresse mail. Connecte-toi." } };
    }
    if (existing && existing.confirmed) {
      return { ok: false, fields: { email: "Cette adresse est déjà reliée à une connexion Google. Clique sur « Continuer avec Google » pour activer ton compte." } };
    }
    if (existing && !existing.confirmed) {
      // Compte fantôme jamais confirmé ni activé : on le remplace.
      await admin.auth.admin.deleteUser(existing.id);
      ({ data: created, error: createError } = await create());
    }
    if (createError || !created?.user) return { ok: false, message: GENERIC_ERROR };
  }
  const userId = created!.user!.id;

  // 3. Le profil + la place, dans une seule transaction verrouillée.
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
    await admin.auth.admin.deleteUser(userId); // rien ne reste si la dernière place vient de partir
    const message = dbMessage(registerError);
    return registerError.message.includes("CODE_") ? { ok: false, fields: { code: message } } : { ok: false, message };
  }

  // 4. Connexion immédiate : le participant arrive sur son écran d'accueil.
  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({ email: v.email, password: v.password });
  after(() => sendWelcomeEmail(v.email, v.first_name));
  if (signInError) redirect("/connexion?compte=cree");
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
// Activation après une première connexion Google
// ---------------------------------------------------------------------------
export async function activateAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const viewer = await getViewer();
  if (!viewer) redirect("/connexion");
  if (viewer.profile) redirect(homeFor(viewer));
  const blocked = await botCheck(form, "activate");
  if (blocked) return { ok: false, message: blocked };
  if (!(await rateLimit("activate", 8, 3600))) return { ok: false, message: TOO_MANY };

  const parsed = activationSchema.safeParse(pick(form, IDENTITY));
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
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
  after(() => sendWelcomeEmail(viewer.email, v.first_name));
  redirect("/bienvenue");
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
  const viewer = await requireParticipant();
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
