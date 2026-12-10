"use server";

import { redirect } from "next/navigation";
import { requireStaffIdentity } from "@/lib/dal";
import { botCheck } from "@/lib/security";
import type { ActionResult } from "@/lib/types";
import { sendAdminEmailOtp, verifyAdminEmailOtp } from "@/lib/admin-mfa";

const TOO_MANY = "Trop de tentatives. Patiente quelques minutes avant de réessayer.";
const SEND_FAILED = "Le code n’a pas pu être envoyé. Vérifie ta boîte mail ou contacte un super-administrateur.";

function identity(viewer: Awaited<ReturnType<typeof requireStaffIdentity>>) {
  return {
    userId: viewer.userId,
    email: viewer.profile.email,
    firstName: viewer.profile.first_name,
    sessionId: viewer.sessionId,
  };
}

export async function sendAdminEmailOtpAction(previousState: ActionResult, form: FormData): Promise<ActionResult> {
  void previousState;
  void form;
  const viewer = await requireStaffIdentity();
  const sent = await sendAdminEmailOtp(identity(viewer));
  return sent
    ? { ok: true, message: `Un code a été envoyé à ${viewer.profile.email}. Il expire dans 10 minutes.` }
    : { ok: false, message: SEND_FAILED };
}

export async function verifyAdminEmailOtpAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const viewer = await requireStaffIdentity();
  const blocked = await botCheck(form, "admin-otp");
  if (blocked) return { ok: false, message: blocked };

  const rawCode = form.get("code");
  const code = typeof rawCode === "string" && rawCode.length <= 20 ? rawCode.trim() : "";
  const result = await verifyAdminEmailOtp(identity(viewer), code);
  if (result === "limited") return { ok: false, message: TOO_MANY };
  if (result === "unavailable") return { ok: false, message: "Vérification indisponible. Réessaie dans quelques instants." };
  if (result === "invalid") return { ok: false, fields: { code: "Code incorrect ou expiré. Demande un nouveau code." } };
  redirect("/admin");
}
