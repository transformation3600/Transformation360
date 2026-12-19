"use server";

import { revalidatePath } from "next/cache";
import { isMailConfigured, sendMonthlyReportEmail } from "@/lib/brevo";
import { requireMember, requireParticipant } from "@/lib/dal";
import { buildMonthlyReport, isReportMonth, renderReportPdf, reportFileName } from "@/lib/report";
import { rateLimit, strictRateLimit } from "@/lib/security";
import { GENERIC_ERROR, dbMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult, SheetPayload } from "@/lib/types";
import {
  dateSchema, fieldErrors, levelSchema, monthPlanSchema, monthReviewSchema, passwordSchema,
  profileSchema, savingsSchema, sheetSchema, transactionSchema, weekPlanSchema, weekReviewSchema,
} from "@/lib/validation";

// Chaque action revérifie l'identité (requireParticipant) puis valide ses
// entrées : une action serveur est une porte publique, jamais un simple bouton.

const invalid = (message = "Certaines informations ne sont pas valides."): ActionResult => ({ ok: false, message });
const nullable = (v: string) => (v === "" ? null : v);

// --- Fiche journalière -------------------------------------------------------
export async function saveSheetAction(date: string, payload: SheetPayload): Promise<ActionResult> {
  await requireParticipant();
  const d = dateSchema.safeParse(date);
  const p = sheetSchema.safeParse(payload);
  if (!d.success || !p.success) return invalid(p.success ? "Date invalide." : p.error.issues[0]?.message);

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_daily_sheet", { p_date: d.data, p_payload: p.data });
  if (error) return { ok: false, message: dbMessage(error) };
  revalidatePath("/aujourdhui");
  revalidatePath(`/fiche/${d.data}`);
  return { ok: true };
}

// --- Planification et bilans -------------------------------------------------
export async function saveWeekPlanAction(input: unknown): Promise<ActionResult> {
  const { userId } = await requireParticipant();
  const p = weekPlanSchema.safeParse(input);
  if (!p.success) return invalid();
  const supabase = await createClient();
  const { error } = await supabase.from("weekly_plans").upsert(
    {
      user_id: userId, week: p.data.week, objectives: p.data.objectives, resolutions: p.data.resolutions,
      book_title: nullable(p.data.book_title), book_author: nullable(p.data.book_author), book_reason: nullable(p.data.book_reason),
    },
    { onConflict: "user_id,week" },
  );
  if (error) return { ok: false, message: dbMessage(error) };
  revalidatePath("/planification");
  return { ok: true, message: "Planification enregistrée." };
}

export async function saveWeekReviewAction(input: unknown): Promise<ActionResult> {
  const { userId } = await requireParticipant();
  const p = weekReviewSchema.safeParse(input);
  if (!p.success) return invalid();
  const supabase = await createClient();
  const { error } = await supabase.from("weekly_plans").upsert(
    {
      user_id: userId, week: p.data.week, review_feeling: nullable(p.data.review_feeling),
      review_learned: nullable(p.data.review_learned), review_achievement: p.data.review_achievement,
      review_lessons: nullable(p.data.review_lessons),
    },
    { onConflict: "user_id,week" },
  );
  if (error) return { ok: false, message: dbMessage(error) };
  revalidatePath("/planification");
  return { ok: true, message: "Bilan enregistré." };
}

export async function saveMonthPlanAction(input: unknown): Promise<ActionResult> {
  const { userId } = await requireParticipant();
  const p = monthPlanSchema.safeParse(input);
  if (!p.success) return invalid();
  const supabase = await createClient();
  const { error } = await supabase.from("monthly_plans").upsert(
    { user_id: userId, month: p.data.month, objectives: p.data.objectives, books: p.data.books, trainings: p.data.trainings },
    { onConflict: "user_id,month" },
  );
  if (error) return { ok: false, message: dbMessage(error) };
  revalidatePath("/planification");
  return { ok: true, message: "Planification enregistrée." };
}

export async function saveMonthReviewAction(input: unknown): Promise<ActionResult> {
  const { userId } = await requireParticipant();
  const p = monthReviewSchema.safeParse(input);
  if (!p.success) return invalid();
  const supabase = await createClient();
  const { error } = await supabase.from("monthly_plans").upsert(
    {
      user_id: userId, month: p.data.month, review_feeling: nullable(p.data.review_feeling),
      review_learned: nullable(p.data.review_learned), review_achievement: p.data.review_achievement,
      review_lessons: nullable(p.data.review_lessons),
    },
    { onConflict: "user_id,month" },
  );
  if (error) return { ok: false, message: dbMessage(error) };
  revalidatePath("/planification");
  return { ok: true, message: "Bilan enregistré." };
}

// --- Reporting financier -----------------------------------------------------
export async function addTransactionAction(input: unknown): Promise<ActionResult> {
  const { userId } = await requireParticipant();
  const p = transactionSchema.safeParse(input);
  if (!p.success) return { ok: false, fields: fieldErrors(p.error) };
  const supabase = await createClient();
  // L'identifiant vient du téléphone : rejouer un envoi hors ligne ne crée pas de doublon.
  const { error } = await supabase
    .from("transactions")
    .upsert({ ...p.data, user_id: userId }, { onConflict: "id", ignoreDuplicates: true });
  if (error) return { ok: false, message: dbMessage(error) };
  revalidatePath("/reporting");
  revalidatePath("/aujourdhui");
  return { ok: true };
}

export async function updateTransactionAction(input: unknown): Promise<ActionResult> {
  await requireParticipant();
  const p = transactionSchema.safeParse(input);
  if (!p.success) return { ok: false, fields: fieldErrors(p.error) };
  const { id, ...rest } = p.data;
  const supabase = await createClient();
  const { error } = await supabase.from("transactions").update(rest).eq("id", id);
  if (error) return { ok: false, message: dbMessage(error) };
  revalidatePath("/reporting");
  revalidatePath("/aujourdhui");
  return { ok: true };
}

export async function deleteTransactionAction(id: string): Promise<ActionResult> {
  await requireParticipant();
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return invalid();
  const supabase = await createClient();
  const { error } = await supabase.from("transactions").delete().eq("id", id);
  if (error) return { ok: false, message: dbMessage(error) };
  revalidatePath("/reporting");
  revalidatePath("/aujourdhui");
  return { ok: true };
}

// --- Challenge Épargne -------------------------------------------------------
export async function chooseLevelAction(input: unknown): Promise<ActionResult> {
  await requireParticipant();
  const p = levelSchema.safeParse(input);
  if (!p.success) return invalid("Ce niveau n’existe pas.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("choose_challenge_level", { p_frequency: p.data.frequency, p_base_amount: p.data.base });
  if (error) return { ok: false, message: dbMessage(error) };
  revalidatePath("/epargne");
  revalidatePath("/aujourdhui");
  return { ok: true };
}

export async function markSavingsAction(input: unknown): Promise<ActionResult> {
  await requireParticipant();
  const p = savingsSchema.safeParse(input);
  if (!p.success) return invalid(p.error.issues[0]?.message);
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_savings", {
    p_frequency: p.data.frequency, p_index: p.data.index, p_answer: p.data.answer,
    p_amount: p.data.answer === "free" ? p.data.amount : null,
  });
  if (error) return { ok: false, message: dbMessage(error) };
  revalidatePath("/epargne");
  revalidatePath("/aujourdhui");
  return { ok: true };
}

// --- Profil ------------------------------------------------------------------
export async function updateProfileAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const { userId } = await requireParticipant();
  const get = (k: string) => (typeof form.get(k) === "string" ? (form.get(k) as string) : "");
  const p = profileSchema.safeParse({
    first_name: get("first_name"), last_name: get("last_name"), whatsapp: get("whatsapp"),
    country: get("country"), city: get("city"), institution: get("institution"),
    leaderboard_public: form.get("leaderboard_public") === "on",
    reminder_morning: get("reminder_morning"), reminder_evening: get("reminder_evening"),
  });
  if (!p.success) return { ok: false, fields: fieldErrors(p.error) };
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      ...p.data,
      city: nullable(p.data.city), institution: nullable(p.data.institution),
      reminder_morning: nullable(p.data.reminder_morning), reminder_evening: nullable(p.data.reminder_evening),
    })
    .eq("id", userId);
  if (error) {
    return error.code === "23514"
      ? { ok: false, message: "L’heure du matin doit être entre 3 h et 12 h, celle du soir entre 16 h et minuit." }
      : { ok: false, message: GENERIC_ERROR };
  }
  revalidatePath("/plus", "layout");
  return { ok: true, message: "Profil enregistré." };
}

/**
 * Changer son mot de passe demande une preuve : un code à six chiffres envoyé à
 * l'adresse du compte. Une session ouverte sur un téléphone laissé déverrouillé
 * ne suffit donc pas. Les comptes créés avec Google passent par le même chemin.
 */
export async function requestPasswordCodeAction(): Promise<ActionResult> {
  const { userId, email } = await requireMember();
  if (!email) return { ok: false, message: GENERIC_ERROR };
  if (!(await rateLimit("password-code", 3, 3600, userId))) return { ok: false, message: "Tu as déjà demandé plusieurs codes. Réessaie dans une heure." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  if (error) {
    console.error("Could not send the password change code.", { status: error.status, code: error.code });
    return { ok: false, message: "Le code n’a pas pu être envoyé. Réessaie dans un instant." };
  }
  return { ok: true, message: email };
}

export async function changePasswordAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const { userId, email } = await requireMember();
  const token = String(form.get("token") ?? "").replace(/\D/g, "");
  if (token.length !== 6) return { ok: false, fields: { token: "Le code contient six chiffres." } };
  const p = passwordSchema.safeParse(form.get("password"));
  if (!p.success) return { ok: false, fields: { password: p.error.issues[0].message } };
  if (form.get("password") !== form.get("confirm")) return { ok: false, fields: { confirm: "Les deux mots de passe ne correspondent pas." } };

  // Six chiffres = un million de possibilités : on plafonne les essais.
  if (!(await strictRateLimit("password-code-verify", 6, 3600, userId))) return { ok: false, message: "Trop d’essais. Demande un nouveau code dans une heure." };

  const supabase = await createClient();
  const { data, error: codeError } = await supabase.auth.verifyOtp({ email, token, type: "recovery" });
  if (codeError || data.user?.id !== userId) return { ok: false, fields: { token: "Ce code est incorrect ou a expiré. Demande un nouveau code." } };

  const { error } = await supabase.auth.updateUser({ password: p.data });
  if (error) return { ok: false, fields: { password: "Ce mot de passe n’est pas accepté. Choisis-en un autre." } };
  await supabase.auth.signOut({ scope: "others" });
  return { ok: true, message: "Mot de passe modifié. Les autres appareils ont été déconnectés." };
}

// --- Notifications -----------------------------------------------------------
// Le serveur enverra des requêtes vers cette adresse : on n'accepte donc que les
// services de notification des navigateurs, jamais une adresse arbitraire (SSRF).
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /\.push\.apple\.com$/];
const isPushEndpoint = (endpoint: string) => {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && !url.username && !url.port && PUSH_HOSTS.some((h) => h.test(url.hostname));
  } catch {
    return false;
  }
};

export async function subscribePushAction(sub: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }): Promise<ActionResult> {
  const { userId } = await requireParticipant();
  const endpoint = sub?.endpoint ?? "";
  const p256dh = sub?.keys?.p256dh ?? "";
  const auth = sub?.keys?.auth ?? "";
  if (!isPushEndpoint(endpoint) || endpoint.length > 1000 || !p256dh || p256dh.length > 200 || !auth || auth.length > 100) return invalid();
  const supabase = await createClient();
  const { error } = await supabase
    .from("push_subscriptions")
    .upsert({ user_id: userId, endpoint, p256dh, auth_key: auth }, { onConflict: "endpoint", ignoreDuplicates: true });
  if (error) return { ok: false, message: GENERIC_ERROR };
  return { ok: true };
}

export async function unsubscribePushAction(endpoint: string): Promise<ActionResult> {
  await requireParticipant();
  if (typeof endpoint !== "string" || endpoint.length > 1000) return invalid();
  const supabase = await createClient();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  return { ok: true };
}

// --- Rapport mensuel ---------------------------------------------------------
export async function emailMonthlyReportAction(month: string): Promise<ActionResult> {
  const { userId, profile } = await requireParticipant();
  if (!isReportMonth(month)) return invalid("Ce mois n’est pas disponible.");
  if (!isMailConfigured()) return { ok: false, message: "L’envoi par mail n’est pas encore activé sur la plateforme. Télécharge le PDF en attendant." };
  // Trois envois par heure : assez pour un usage normal, pas pour inonder une boîte.
  if (!(await rateLimit("report-mail", 3, 3600, userId))) return { ok: false, message: "Tu as déjà demandé ce rapport plusieurs fois. Réessaie dans une heure." };

  try {
    const report = await buildMonthlyReport(profile, month);
    const pdf = await renderReportPdf(report);
    const sent = await sendMonthlyReportEmail(profile.email, profile.first_name, report.label, { name: reportFileName(month), content: Buffer.from(pdf).toString("base64") });
    return sent ? { ok: true, message: `Rapport envoyé à ${profile.email}.` } : { ok: false, message: "Le mail n’a pas pu partir. Réessaie dans un instant ou télécharge le PDF." };
  } catch {
    return { ok: false, message: GENERIC_ERROR };
  }
}
