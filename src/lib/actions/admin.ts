"use server";

import { randomBytes, randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { sendAdminEmailRecoveryNotice, sendNudgeEmail, sendStaffInviteEmail, sendWelcomeEmail } from "@/lib/brevo";
import { requireAdmin, requireSuperAdmin } from "@/lib/dal";
import { GENERIC_ERROR, dbMessage } from "@/lib/errors";
import { broadcast } from "@/lib/messaging";
import { pushToUsers } from "@/lib/push";
import { forgetBan } from "@/lib/ban";
import { rateLimit, strictRateLimit } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { youtubeId } from "@/lib/youtube";
import { clip, fetchYoutubeMeta } from "@/lib/youtube-meta";
import type { ActionResult } from "@/lib/types";
import { accessCodeSchema, broadcastSchema, cleanText, emailSchema, fieldErrors, reminderSchema, whatsappSchema } from "@/lib/validation";

// Toutes les actions commencent par requireAdmin() / requireSuperAdmin().
// La clé de service n'est utilisée qu'après ce contrôle, et seulement quand
// l'opération l'exige (compte d'authentification, envoi de messages).

const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
// Tout champ de formulaire est débarrassé des caractères de contrôle et invisibles.
const str = (form: FormData, k: string) => (typeof form.get(k) === "string" ? cleanText(form.get(k) as string) : "");
const BAD: ActionResult = { ok: false, message: "Demande invalide." };

// --- Codes d'accès -----------------------------------------------------------
// Sans 0, O, 1, I ni L : le code se lit et se dicte sans confusion.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const randomSuffix = () => Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");

export async function createCodeAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const { userId } = await requireAdmin();
  const typed = str(form, "code").trim();
  const session = str(form, "session_name");
  // Sans code saisi, on en propose un à partir du nom de la session, terminé par
  // quatre caractères tirés au hasard : T360-DLA-7K3Q. Un code qui se suit
  // (…-01, …-02) se devinerait, et n'importe qui pourrait prendre une place.
  const prefix = (session.normalize("NFD").replace(/[^A-Za-z]/g, "").slice(0, 3) || "SES").toUpperCase();
  const candidates = typed ? [typed] : Array.from({ length: 5 }, () => `T360-${prefix}-${randomSuffix()}`);

  const supabase = await createClient();
  for (const code of candidates) {
    const p = accessCodeSchema.safeParse({ code, session_name: session, seats: Number(str(form, "seats")) });
    if (!p.success) return { ok: false, fields: fieldErrors(p.error) };
    const { error } = await supabase.from("access_codes").insert({ ...p.data, created_by: userId });
    if (!error) {
      revalidatePath("/admin/codes");
      return { ok: true, message: `Code ${p.data.code} créé.` };
    }
    if (error.code !== "23505") return { ok: false, message: dbMessage(error) };
    if (typed) return { ok: false, fields: { code: "Ce code existe déjà. Choisis-en un autre." } };
  }
  return { ok: false, fields: { code: "Impossible de générer un code libre. Saisis-le toi-même." } };
}

export async function toggleCodeAction(id: string, active: boolean): Promise<ActionResult> {
  await requireAdmin();
  if (!isUuid(id) || typeof active !== "boolean") return BAD;
  const supabase = await createClient();
  const { error } = await supabase.from("access_codes").update({ is_active: active }).eq("id", id);
  if (error) return { ok: false, message: dbMessage(error) };
  revalidatePath("/admin/codes");
  return { ok: true };
}

// --- Comptes -----------------------------------------------------------------
export async function setStatusAction(userId: string, status: "active" | "suspended"): Promise<ActionResult> {
  await requireAdmin();
  if (!isUuid(userId) || (status !== "active" && status !== "suspended")) return BAD;
  const supabase = await createClient();
  // La fonction SQL revérifie les droits (un admin ne touche pas à l'équipe) et journalise.
  const { error } = await supabase.rpc("admin_set_status", { p_user: userId, p_status: status });
  if (error) return { ok: false, message: dbMessage(error) };
  // Côté authentification : on bloque aussi le renouvellement de session.
  await createAdminClient().auth.admin.updateUserById(userId, { ban_duration: status === "suspended" ? "876000h" : "none" });
  revalidatePath("/admin", "layout");
  return { ok: true };
}

/** Active un compte créé sans code en le rattachant à une session (code perdu, inscription tardive). */
export async function activateAccountAction(userId: string, codeId: string): Promise<ActionResult> {
  await requireAdmin();
  if (!isUuid(userId)) return BAD;
  if (!isUuid(codeId)) return { ok: false, message: "Choisis la session à laquelle rattacher ce compte." };
  const supabase = await createClient();
  // La fonction SQL revérifie les droits, verrouille les places et journalise.
  const { error } = await supabase.rpc("admin_activate_account", { p_user: userId, p_code_id: codeId });
  if (error) return { ok: false, message: dbMessage(error) };

  const { data: target } = await createAdminClient().from("profiles").select("email, first_name").eq("id", userId).maybeSingle();
  if (target) await sendWelcomeEmail(target.email, target.first_name);
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Compte activé." };
}

/** Suite donnée à une demande de code : l'équipe a pris contact, ou classe la demande. */
export async function resolveCodeRequestAction(userId: string, outcome: "contacted" | "declined"): Promise<ActionResult> {
  const me = await requireAdmin();
  if (!isUuid(userId) || (outcome !== "contacted" && outcome !== "declined")) return BAD;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .update({ code_request_status: outcome })
    .eq("id", userId)
    .eq("role", "participant")
    .eq("status", "pending")
    .not("code_requested_at", "is", null)
    .select("id");
  if (error) return { ok: false, message: GENERIC_ERROR };
  if (!data?.length) return { ok: false, message: "Cette demande n’existe plus." };
  await admin.rpc("write_audit", { p_actor: me.userId, p_action: `account.code_request_${outcome}`, p_target: userId, p_meta: {} });
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function deleteAccountAction(userId: string): Promise<ActionResult> {
  const me = await requireAdmin();
  if (!isUuid(userId) || userId === me.userId) return BAD;
  const admin = createAdminClient();
  const { data: target } = await admin.from("profiles").select("role, email").eq("id", userId).maybeSingle();
  if (!target) return { ok: false, message: dbMessage({ message: "USER_NOT_FOUND" }) };
  if (target.role === "super_admin") return { ok: false, message: dbMessage({ message: "NOT_ALLOWED" }) };
  if (target.role === "admin" && me.profile.role !== "super_admin") return { ok: false, message: dbMessage({ message: "NOT_ALLOWED" }) };

  await admin.rpc("write_audit", { p_actor: me.userId, p_action: "account.delete", p_target: userId, p_meta: { role: target.role } });
  const { error } = await admin.auth.admin.deleteUser(userId); // cascade : toutes ses données partent avec
  if (error) return { ok: false, message: GENERIC_ERROR };
  revalidatePath("/admin", "layout");
  return { ok: true };
}

// --- Relances et messages ----------------------------------------------------
const NUDGE = "Ton suivi t’attend. Cinq minutes suffisent : écris tes objectifs du jour, note ton reporting et marque ton épargne.";

export async function nudgeAction(userId: string): Promise<ActionResult> {
  const me = await requireAdmin();
  if (!isUuid(userId)) return BAD;
  if (!(await rateLimit("nudge", 60, 3600, me.userId))) return { ok: false, message: "Trop de relances envoyées. Réessaie plus tard." };
  // Une seule relance par personne et par jour.
  if (!(await rateLimit("nudge-user", 1, 86400, userId))) return { ok: false, message: "Ce participant a déjà été relancé aujourd’hui." };

  const admin = createAdminClient();
  const { data: target } = await admin.from("profiles").select("email, first_name, role, status").eq("id", userId).maybeSingle();
  if (!target || target.role !== "participant" || target.status !== "active") return BAD;

  const [delivered, mailed] = await Promise.all([
    pushToUsers([userId], { title: "TRANSFORMATION 360", body: NUDGE, url: "/aujourdhui" }),
    sendNudgeEmail(target.email, target.first_name, NUDGE),
  ]);
  await admin.from("message_logs").insert({
    kind: "nudge", sent_by: me.userId, target: userId, message: NUDGE, recipients: 1, delivered: delivered || mailed ? 1 : 0,
  });
  return delivered || mailed
    ? { ok: true, message: "Relance envoyée." }
    : { ok: false, message: "La relance n’a pas pu partir : notifications et e-mails ne sont pas encore configurés." };
}

export async function broadcastAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const me = await requireAdmin();
  const p = broadcastSchema.safeParse({ message: str(form, "message"), target_code_id: str(form, "target_code_id") });
  if (!p.success) return { ok: false, fields: fieldErrors(p.error) };
  if (!(await rateLimit("broadcast", 10, 3600, me.userId))) return { ok: false, message: "Trop de messages envoyés. Réessaie plus tard." };
  const result = await broadcast(p.data.message, p.data.target_code_id || null, me.userId);
  revalidatePath("/admin/rappels");
  return { ok: true, message: `Message envoyé : ${result.delivered} participant(s) atteint(s) sur ${result.recipients}.` };
}

// --- Rappels programmés ------------------------------------------------------
export async function createReminderAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const { userId } = await requireAdmin();
  const p = reminderSchema.safeParse({
    moment: str(form, "moment"), send_time: str(form, "send_time"), once_date: str(form, "once_date"),
    channel: str(form, "channel"), message: str(form, "message"), target_code_id: str(form, "target_code_id"),
  });
  if (!p.success) return { ok: false, fields: fieldErrors(p.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("reminders").insert({
    moment: p.data.moment, send_time: p.data.send_time, channel: p.data.channel, message: p.data.message,
    once_date: p.data.moment === "once" ? p.data.once_date : null,
    target_code_id: p.data.target_code_id || null, created_by: userId,
  });
  if (error) return { ok: false, message: dbMessage(error) };
  revalidatePath("/admin/rappels");
  return { ok: true, message: "Rappel programmé." };
}

export async function toggleReminderAction(id: string, active: boolean): Promise<ActionResult> {
  await requireAdmin();
  if (!isUuid(id) || typeof active !== "boolean") return BAD;
  const supabase = await createClient();
  const { error } = await supabase.from("reminders").update({ is_active: active }).eq("id", id);
  if (error) return { ok: false, message: dbMessage(error) };
  revalidatePath("/admin/rappels");
  return { ok: true };
}

export async function deleteReminderAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  if (!isUuid(id)) return BAD;
  const supabase = await createClient();
  const { error } = await supabase.from("reminders").delete().eq("id", id);
  if (error) return { ok: false, message: dbMessage(error) };
  revalidatePath("/admin/rappels");
  return { ok: true };
}

// --- Équipe (super-administrateur uniquement) --------------------------------
export async function createStaffAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const me = await requireSuperAdmin();
  const email = emailSchema.safeParse(str(form, "email"));
  const whatsapp = whatsappSchema.safeParse(str(form, "whatsapp"));
  const first = str(form, "first_name").trim();
  const last = str(form, "last_name").trim();
  const fields: Record<string, string> = {};
  if (!email.success) fields.email = "Adresse mail invalide.";
  if (!whatsapp.success) fields.whatsapp = "Numéro WhatsApp invalide.";
  if (!first || first.length > 60 || /[\r\n\t]/.test(first)) fields.first_name = "Indique le prénom (60 caractères au plus).";
  if (!last || last.length > 60 || /[\r\n\t]/.test(last)) fields.last_name = "Indique le nom (60 caractères au plus).";
  if (!email.success || !whatsapp.success || Object.keys(fields).length) return { ok: false, fields };

  const admin = createAdminClient();
  const { data: created, error } = await admin.auth.admin.createUser({
    email: email.data, password: randomBytes(32).toString("base64url"), email_confirm: true,
  });
  if (error || !created.user) return { ok: false, fields: { email: "Un compte existe déjà avec cette adresse mail." } };

  const { error: profileError } = await admin.from("profiles").insert({
    id: created.user.id, email: email.data, first_name: first, last_name: last, whatsapp: whatsapp.data, role: "admin",
  });
  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return { ok: false, message: GENERIC_ERROR };
  }
  await admin.rpc("write_audit", { p_actor: me.userId, p_action: "staff.create", p_target: created.user.id, p_meta: { email: email.data } });
  await sendStaffInviteEmail(email.data, first);
  revalidatePath("/admin/equipe");
  return { ok: true, message: "Administrateur créé. Il peut demander un lien de connexion sur la page dédiée." };
}

export async function removeStaffAction(userId: string): Promise<ActionResult> {
  const me = await requireSuperAdmin();
  if (!isUuid(userId) || userId === me.userId) return BAD;
  const admin = createAdminClient();
  const { data: target } = await admin.from("profiles").select("role").eq("id", userId).maybeSingle();
  if (!target || target.role !== "admin") return BAD;
  await admin.rpc("write_audit", { p_actor: me.userId, p_action: "staff.delete", p_target: userId, p_meta: {} });
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) return { ok: false, message: GENERIC_ERROR };
  revalidatePath("/admin/equipe");
  return { ok: true };
}

export async function recoverStaffEmailAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const me = await requireSuperAdmin();
  const userId = str(form, "user_id");
  const email = emailSchema.safeParse(str(form, "new_email"));
  if (!isUuid(userId) || userId === me.userId) return BAD;
  if (!email.success) return { ok: false, fields: { new_email: "Adresse mail invalide." } };
  if (str(form, "verified") !== "yes") {
    return { ok: false, message: "Confirme la vérification d’identité avant de continuer." };
  }
  if (!(await strictRateLimit("admin-email-recovery-ip", 5, 3600))) return { ok: false, message: "Trop de tentatives. Réessaie plus tard." };
  if (!(await strictRateLimit("admin-email-recovery-actor", 3, 3600, me.userId))) return { ok: false, message: "Trop de réinitialisations. Réessaie plus tard." };

  const admin = createAdminClient();
  const { data: target, error: targetError } = await admin
    .from("profiles")
    .select("email, first_name, role")
    .eq("id", userId)
    .maybeSingle();
  if (targetError) {
    console.error("Could not load staff account for email recovery.", targetError);
    return { ok: false, message: GENERIC_ERROR };
  }
  if (!target || !["admin", "super_admin"].includes(target.role)) return BAD;
  if (email.data === target.email) return { ok: false, fields: { new_email: "Saisis une nouvelle adresse mail." } };

  const { error: authError } = await admin.auth.admin.updateUserById(userId, {
    email: email.data,
    email_confirm: true,
  });
  if (authError) {
    console.error("Supabase Auth email recovery failed.", authError);
    return { ok: false, fields: { new_email: "Cette adresse est déjà utilisée ou ne peut pas être modifiée." } };
  }

  const { error: recoveryError } = await admin.rpc("complete_admin_email_recovery", {
    p_actor: me.userId,
    p_target: userId,
    p_old_email: target.email,
    p_new_email: email.data,
  });
  if (recoveryError) {
    console.error("Admin email recovery transaction failed.", recoveryError);
    const { error: rollbackError } = await admin.auth.admin.updateUserById(userId, {
      email: target.email,
      email_confirm: true,
    });
    if (rollbackError) {
      console.error("Supabase Auth email rollback failed after recovery error.", rollbackError);
      return { ok: false, message: "La mise à jour est incomplète. Contacte immédiatement l’assistance." };
    }
    return { ok: false, message: "La réinitialisation n’a pas abouti. Réessaie." };
  }

  if (!(await sendAdminEmailRecoveryNotice(target.email, target.first_name, email.data))) {
    console.error("Could not send admin email recovery notice to the previous address.");
  }
  revalidatePath("/admin/equipe");
  return { ok: true, message: "Adresse mise à jour, OTP et sessions précédentes révoqués. Le prochain code sera envoyé à la nouvelle adresse." };
}

// --- Formations vidéo --------------------------------------------------------
const MAX_VIDEOS = 50;
const VIDEO_LINK = "Colle le lien d’une vidéo YouTube (youtube.com ou youtu.be).";
const VIDEO_TITLE = "Donne un titre à la vidéo (140 caractères au plus).";

function refreshTrainings() {
  revalidatePath("/admin/formations");
  revalidatePath("/formations", "layout");
  revalidatePath("/aujourdhui");
}

export async function createTrainingAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const { userId } = await requireAdmin();
  const title = str(form, "title").trim();
  const description = str(form, "description").trim();
  const urls = form.getAll("video_url").map((v) => (typeof v === "string" ? v.slice(0, 300) : ""));
  const titles = form.getAll("video_title").map((v) => (typeof v === "string" ? cleanText(v).trim() : ""));

  const fields: Record<string, string> = {};
  if (title.length < 2 || title.length > 140) fields.title = "Donne un titre à la formation (140 caractères au plus).";
  if (description.length > 600) fields.description = "La description fait 600 caractères au plus.";
  if (urls.length === 0 || urls.length !== titles.length) fields.videos = "Ajoute au moins une vidéo.";
  if (urls.length > MAX_VIDEOS) fields.videos = `Une formation contient ${MAX_VIDEOS} vidéos au plus.`;

  const seen = new Set<string>();
  const videos = urls.slice(0, MAX_VIDEOS).map((url, index) => {
    const id = youtubeId(url);
    if (!id) fields[`video_url_${index}`] = VIDEO_LINK;
    else if (seen.has(id)) fields[`video_url_${index}`] = "Cette vidéo est déjà dans la formation.";
    else seen.add(id);
    const videoTitle = titles[index] ?? "";
    if (videoTitle.length < 2 || videoTitle.length > 140) fields[`video_title_${index}`] = VIDEO_TITLE;
    return { position: index + 1, title: videoTitle, youtube_id: id ?? "" };
  });
  if (Object.keys(fields).length) return { ok: false, fields };

  const supabase = await createClient();
  const { data: training, error } = await supabase.from("trainings")
    .insert({ title, description: description || null, is_published: form.get("draft") !== "on", created_by: userId })
    .select("id")
    .single();
  if (error || !training) return { ok: false, message: error ? dbMessage(error) : GENERIC_ERROR };

  const { error: videoError } = await supabase.from("training_videos").insert(videos.map((video) => ({ ...video, training_id: training.id })));
  if (videoError) {
    // Pas de formation vide : on retire celle qu'on vient de créer.
    await supabase.from("trainings").delete().eq("id", training.id);
    return { ok: false, message: dbMessage(videoError) };
  }
  refreshTrainings();
  return { ok: true, message: videos.length > 1 ? `Formation ajoutée avec ${videos.length} vidéos.` : "Formation ajoutée." };
}

export async function addTrainingVideoAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const trainingId = str(form, "training_id");
  if (!isUuid(trainingId)) return BAD;
  const title = str(form, "video_title").trim();
  const video = youtubeId(str(form, "video_url"));

  const fields: Record<string, string> = {};
  if (!video) fields.video_url = VIDEO_LINK;
  if (title.length < 2 || title.length > 140) fields.video_title = VIDEO_TITLE;
  if (Object.keys(fields).length) return { ok: false, fields };

  const supabase = await createClient();
  const { data: existing, error: readError } = await supabase.from("training_videos").select("youtube_id, position").eq("training_id", trainingId);
  if (readError) return { ok: false, message: dbMessage(readError) };
  if (existing.some((row) => row.youtube_id === video)) return { ok: false, fields: { video_url: "Cette vidéo est déjà dans la formation." } };
  if (existing.length >= MAX_VIDEOS) return { ok: false, message: `Une formation contient ${MAX_VIDEOS} vidéos au plus.` };

  const position = existing.reduce((max, row) => Math.max(max, row.position), 0) + 1;
  const { error } = await supabase.from("training_videos").insert({ training_id: trainingId, position, title, youtube_id: video });
  if (error) return { ok: false, message: dbMessage(error) };
  refreshTrainings();
  return { ok: true, message: "Vidéo ajoutée à la formation." };
}

export async function moveTrainingVideoAction(id: string, direction: "up" | "down"): Promise<ActionResult> {
  await requireAdmin();
  if (!isUuid(id) || (direction !== "up" && direction !== "down")) return BAD;
  const supabase = await createClient();
  const { data: video } = await supabase.from("training_videos").select("training_id").eq("id", id).maybeSingle();
  if (!video) return BAD;
  const { data: rows, error } = await supabase.from("training_videos")
    .select("id, position")
    .eq("training_id", video.training_id)
    .order("position")
    .order("created_at");
  if (error) return { ok: false, message: dbMessage(error) };

  const order = rows.map((row) => row.id);
  const from = order.indexOf(id);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= order.length) return { ok: true };
  [order[from], order[to]] = [order[to], order[from]];

  // On renumérote 1, 2, 3… et on n'écrit que les lignes qui changent.
  for (const [index, rowId] of order.entries()) {
    if (rows.find((row) => row.id === rowId)?.position === index + 1) continue;
    const { error: moveError } = await supabase.from("training_videos").update({ position: index + 1 }).eq("id", rowId);
    if (moveError) return { ok: false, message: dbMessage(moveError) };
  }
  refreshTrainings();
  return { ok: true };
}

export async function deleteTrainingVideoAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  if (!isUuid(id)) return BAD;
  const supabase = await createClient();
  const { data: video } = await supabase.from("training_videos").select("training_id").eq("id", id).maybeSingle();
  if (!video) return BAD;
  const { count, error: countError } = await supabase.from("training_videos").select("id", { count: "exact", head: true }).eq("training_id", video.training_id);
  if (countError) return { ok: false, message: dbMessage(countError) };
  if ((count ?? 0) <= 1) return { ok: false, message: "Une formation garde au moins une vidéo. Supprime plutôt la formation." };
  const { error } = await supabase.from("training_videos").delete().eq("id", id);
  if (error) return { ok: false, message: dbMessage(error) };
  refreshTrainings();
  return { ok: true };
}

/** Titre et description lus sur YouTube, pour préremplir le formulaire d'ajout. */
export async function fetchTrainingMetaAction(url: string): Promise<{ ok: true; title: string; description: string } | { ok: false; message: string }> {
  await requireAdmin();
  const video = typeof url === "string" && url.length <= 300 ? youtubeId(url) : null;
  if (!video) return { ok: false, message: "Colle le lien d’une vidéo YouTube (youtube.com ou youtu.be)." };
  const meta = await fetchYoutubeMeta(video);
  if (!meta) return { ok: false, message: "Impossible de lire cette vidéo sur YouTube. Vérifie le lien ou saisis le titre à la main." };
  return { ok: true, title: clip(meta.title, 140), description: clip(meta.description, 600) };
}

export async function toggleTrainingAction(id: string, published: boolean): Promise<ActionResult> {
  await requireAdmin();
  if (!isUuid(id) || typeof published !== "boolean") return BAD;
  const supabase = await createClient();
  const { error } = await supabase.from("trainings").update({ is_published: published }).eq("id", id);
  if (error) return { ok: false, message: dbMessage(error) };
  refreshTrainings();
  return { ok: true };
}

export async function deleteTrainingAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  if (!isUuid(id)) return BAD;
  const supabase = await createClient();
  const { error } = await supabase.from("trainings").delete().eq("id", id);
  if (error) return { ok: false, message: dbMessage(error) };
  refreshTrainings();
  return { ok: true };
}

// --- Sécurité : adresses bannies ---------------------------------------------
export async function liftBanAction(ipHash: string): Promise<ActionResult> {
  const me = await requireSuperAdmin();
  if (typeof ipHash !== "string" || !/^[0-9a-f]{32}$/.test(ipHash)) return BAD;
  const admin = createAdminClient();
  const { error } = await admin.rpc("lift_ip_ban", { p_ip_hash: ipHash });
  if (error) return { ok: false, message: GENERIC_ERROR };
  forgetBan(ipHash);
  await admin.rpc("write_audit", { p_actor: me.userId, p_action: "security.lift_ban", p_target: null, p_meta: { ip_hash: ipHash } });
  revalidatePath("/admin/securite");
  return { ok: true };
}
