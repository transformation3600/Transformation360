import "server-only";
import { createHmac, randomInt } from "node:crypto";
import { sendAdminLoginCode } from "@/lib/brevo";
import { env } from "@/lib/env";
import { strictRateLimit } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";

const CODE_TTL_MS = 10 * 60 * 1000;
const GRANT_TTL_MS = 12 * 60 * 60 * 1000;

export type AdminIdentity = {
  userId: string;
  email: string;
  firstName: string;
  sessionId: string;
};

function hashCode(userId: string, sessionId: string, code: string) {
  return createHmac("sha256", env.supabaseServiceKey).update(`${userId}:${sessionId}:${code}`).digest("hex");
}

export async function isAdminMfaVerified(userId: string, sessionId: string): Promise<boolean> {
  if (!env.supabaseServiceKey) {
    console.error("Admin MFA grant check failed: SUPABASE_SERVICE_ROLE_KEY is missing.");
    return false;
  }
  try {
    const { data, error } = await createAdminClient()
      .from("admin_mfa_sessions")
      .select("session_id")
      .eq("user_id", userId)
      .eq("session_id", sessionId)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (error) {
      console.error("Admin MFA grant check failed.", error);
      return false;
    }
    return Boolean(data);
  } catch (error) {
    console.error("Admin MFA grant request failed.", error);
    return false;
  }
}

export async function sendAdminEmailOtp(identity: AdminIdentity): Promise<boolean> {
  if (!env.supabaseServiceKey || !env.brevoApiKey || !env.brevoSenderEmail) return false;
  if (!(await strictRateLimit("admin-otp-send-ip", 8, 900))) return false;
  if (!(await strictRateLimit("admin-otp-send-user", 3, 900, identity.userId))) return false;

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const codeHash = hashCode(identity.userId, identity.sessionId, code);
  const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();
  const admin = createAdminClient();
  try {
    const { error } = await admin.from("admin_email_otp_challenges").upsert(
      { user_id: identity.userId, session_id: identity.sessionId, code_hash: codeHash, expires_at: expiresAt },
      { onConflict: "session_id" },
    );
    if (error) {
      console.error("Admin OTP challenge could not be stored.", error);
      return false;
    }
  } catch (error) {
    console.error("Admin OTP challenge request failed.", error);
    return false;
  }

  if (await sendAdminLoginCode(identity.email, identity.firstName, code)) return true;

  try {
    const { error: deleteError } = await admin
      .from("admin_email_otp_challenges")
      .delete()
      .eq("session_id", identity.sessionId)
      .eq("code_hash", codeHash);
    if (deleteError) console.error("Unsent admin OTP challenge could not be removed.", deleteError);
  } catch (error) {
    console.error("Unsent admin OTP cleanup request failed.", error);
  }
  return false;
}

export async function verifyAdminEmailOtp(identity: AdminIdentity, code: string): Promise<"verified" | "invalid" | "limited" | "unavailable"> {
  if (!(await strictRateLimit("admin-otp-verify-ip", 12, 900))) return "limited";
  if (!(await strictRateLimit("admin-otp-verify-user", 5, 900, identity.userId))) return "limited";
  if (!/^\d{6}$/.test(code)) return "invalid";
  if (!env.supabaseServiceKey) return "unavailable";

  try {
    const { data, error } = await createAdminClient().rpc("consume_admin_email_otp", {
      p_user_id: identity.userId,
      p_session_id: identity.sessionId,
      p_code_hash: hashCode(identity.userId, identity.sessionId, code),
      p_grant_expires_at: new Date(Date.now() + GRANT_TTL_MS).toISOString(),
    });
    if (error) {
      console.error("Admin OTP verification failed.", error);
      return "unavailable";
    }
    if (data === true) return "verified";
  } catch (error) {
    console.error("Admin OTP verification request failed.", error);
    return "unavailable";
  }
  return "invalid";
}
