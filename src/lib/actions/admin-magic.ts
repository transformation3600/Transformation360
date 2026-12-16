"use server";

import { clientIp, botCheck, strictRateLimit, verifyTurnstile } from "@/lib/security";
import { fingerprint } from "@/lib/ip";
import { env, isSupabaseConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { emailSchema } from "@/lib/validation";
import type { ActionResult } from "@/lib/types";

const GENERIC_MESSAGE = "Si cette adresse est habilitée pour l’administration, un lien de connexion vient de lui être envoyé. Il expire dans 10 minutes.";
const TOO_MANY = "Trop de demandes. Patiente quelques minutes avant de réessayer.";
const UNAVAILABLE = "La connexion administrateur est temporairement indisponible. Réessaie plus tard.";
const CAPTCHA_MESSAGE = "Une activité répétée a été détectée. Termine la vérification anti-robot pour continuer.";

async function writeMagicLinkAudit(
  admin: ReturnType<typeof createAdminClient>,
  actorId: string | null,
  email: string,
  ip: string,
  action: string,
  outcome: string,
) {
  const { error } = await admin.rpc("write_audit", {
    p_actor: actorId,
    p_action: action,
    p_target: fingerprint(email),
    p_meta: { ip_hash: fingerprint(ip), outcome },
  });
  if (error) console.error("Admin magic-link audit event could not be written.", error);
  return !error;
}

export async function requestAdminMagicLinkAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  if (!env.adminSiteUrl) {
    console.error("Admin magic-link request failed: ADMIN_SITE_URL is not configured.");
    return { ok: false, message: UNAVAILABLE };
  }
  if (!isSupabaseConfigured() || !env.supabaseServiceKey) {
    console.error("Admin magic-link request failed: Supabase server credentials are missing.");
    return { ok: false, message: UNAVAILABLE };
  }

  const blocked = await botCheck(form, "admin-magic-link");
  if (blocked) return { ok: false, message: blocked };

  const parsed = emailSchema.safeParse(form.get("email"));
  if (!parsed.success) return { ok: false, fields: { email: "Cette adresse mail n’est pas valide." } };

  const [ipBelowChallengeThreshold, emailBelowChallengeThreshold] = await Promise.all([
    strictRateLimit("admin-magic-challenge-ip", 2, 900),
    strictRateLimit("admin-magic-challenge-email", 2, 900, parsed.data),
  ]);
  const challengeRequired = !ipBelowChallengeThreshold || !emailBelowChallengeThreshold;
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const turnstileConfigured = Boolean(env.turnstileSecret && siteKey);

  if (challengeRequired && Boolean(env.turnstileSecret) !== Boolean(siteKey)) {
    console.error("Admin magic-link challenge is unavailable: Turnstile keys are incomplete.");
    return { ok: false, message: UNAVAILABLE };
  }
  if (challengeRequired && turnstileConfigured) {
    const token = form.get("cf-turnstile-response");
    if (typeof token !== "string" || token.length === 0) {
      return { ok: false, message: CAPTCHA_MESSAGE, requiresTurnstile: true };
    }
    if (!(await verifyTurnstile(token))) {
      return { ok: false, message: CAPTCHA_MESSAGE, requiresTurnstile: true };
    }
  }

  const [ipAllowed, emailAllowed] = await Promise.all([
    strictRateLimit("admin-magic-link-ip", 8, 900),
    strictRateLimit("admin-magic-link-email", 4, 900, parsed.data),
  ]);
  if (!ipAllowed || !emailAllowed) return { ok: false, message: TOO_MANY };

  const ip = await clientIp();
  const admin = createAdminClient();
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id, role, status")
    .eq("email", parsed.data)
    .maybeSingle();
  if (profileError) {
    console.error("Admin magic-link eligibility check failed.", profileError);
    return { ok: false, message: UNAVAILABLE };
  }

  const eligible = profile?.status === "active" && (profile.role === "admin" || profile.role === "super_admin");
  const actorId = eligible ? profile.id : null;
  if (!(await writeMagicLinkAudit(admin, actorId, parsed.data, ip, "security.admin_magic_link_requested", eligible ? "eligible" : "not_authorized"))) {
    return { ok: false, message: UNAVAILABLE };
  }
  if (!eligible) return { ok: true, message: GENERIC_MESSAGE };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: `${env.adminSiteUrl}/auth/admin-magic`,
    },
  });

  const outcome = error ? "delivery_failed" : "sent";
  if (error) console.error("Admin magic-link email could not be sent.", { status: error.status, code: error.code });
  await writeMagicLinkAudit(admin, profile.id, parsed.data, ip, "security.admin_magic_link_delivery", outcome);
  return { ok: true, message: GENERIC_MESSAGE };
}
