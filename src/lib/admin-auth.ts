import "server-only";
import { fingerprint } from "@/lib/ip";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";

export async function grantAdminMagicSession(userId: string, sessionId: string): Promise<boolean> {
  if (!env.supabaseServiceKey) {
    console.error("Admin magic-link session grant failed: SUPABASE_SERVICE_ROLE_KEY is missing.");
    return false;
  }
  try {
    const { data, error } = await createAdminClient().rpc("grant_admin_magic_session", {
      p_user_id: userId,
      p_session_id: sessionId,
    });
    if (error) {
      console.error("Admin magic-link session grant failed.", error);
      return false;
    }
    return data === true;
  } catch (error) {
    console.error("Admin magic-link session grant request failed.", error);
    return false;
  }
}

export async function isAdminMagicSessionVerified(userId: string, sessionId: string): Promise<boolean> {
  if (!env.supabaseServiceKey) {
    console.error("Admin magic-link session check failed: SUPABASE_SERVICE_ROLE_KEY is missing.");
    return false;
  }
  try {
    const { data, error } = await createAdminClient()
      .from("admin_magic_sessions")
      .select("session_id")
      .eq("user_id", userId)
      .eq("session_id", sessionId)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (error) {
      console.error("Admin magic-link session check failed.", error);
      return false;
    }
    return Boolean(data);
  } catch (error) {
    console.error("Admin magic-link session check request failed.", error);
    return false;
  }
}

export async function revokeAdminMagicSessions(userId: string): Promise<void> {
  if (!env.supabaseServiceKey) {
    console.error("Admin magic-link session revocation failed: SUPABASE_SERVICE_ROLE_KEY is missing.");
    return;
  }
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("admin_magic_sessions")
      .delete()
      .eq("user_id", userId)
      .select("session_id");
    if (error) {
      console.error("Admin magic-link session revocation failed.", error);
      return;
    }
    if (data?.length) {
      const { error: auditError } = await admin.rpc("write_audit", {
        p_actor: userId,
        p_action: "security.admin_magic_link_logout",
        p_target: userId,
        p_meta: {},
      });
      if (auditError) console.error("Admin magic-link logout could not be audited.", auditError);
    }
  } catch (error) {
    console.error("Admin magic-link session revocation request failed.", error);
  }
}

export async function logAdminMagicLinkFailure(ip: string, outcome: string): Promise<void> {
  if (!env.supabaseServiceKey) {
    console.error("Admin magic-link failure could not be audited: SUPABASE_SERVICE_ROLE_KEY is missing.");
    return;
  }
  const ipHash = fingerprint(ip);
  try {
    const { error } = await createAdminClient().rpc("write_audit", {
      p_actor: null,
      p_action: "security.admin_magic_link_failed",
      p_target: ipHash,
      p_meta: { ip_hash: ipHash, outcome },
    });
    if (error) console.error("Admin magic-link failure could not be audited.", error);
  } catch (error) {
    console.error("Admin magic-link failure audit request failed.", error);
  }
}
