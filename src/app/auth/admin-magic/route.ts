import { NextResponse, type NextRequest } from "next/server";
import { grantAdminMagicSession, logAdminMagicLinkFailure } from "@/lib/admin-auth";
import { clientIp, strictRateLimit } from "@/lib/security";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const ip = await clientIp();
  const redirectTo = (path: string) => {
    const response = NextResponse.redirect(new URL(path, request.nextUrl.origin));
    response.headers.set("Cache-Control", "no-store");
    return response;
  };

  if (!(await strictRateLimit("admin-magic-callback-ip", 20, 900))) {
    await logAdminMagicLinkFailure(ip, "rate_limited");
    return redirectTo("/connexion/admin?erreur=lien");
  }

  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  if (!tokenHash || tokenHash.length > 4096 || type !== "email") {
    await logAdminMagicLinkFailure(ip, "invalid_link_parameters");
    return redirectTo("/connexion/admin?erreur=lien");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
  if (error || !data.user) {
    await logAdminMagicLinkFailure(ip, "invalid_or_expired");
    return redirectTo("/connexion/admin?erreur=lien");
  }

  const { data: claims, error: claimsError } = await supabase.auth.getClaims();
  const sessionId = claims?.claims?.session_id;
  if (claimsError || typeof sessionId !== "string" || !(await grantAdminMagicSession(data.user.id, sessionId))) {
    await logAdminMagicLinkFailure(ip, "not_authorized_or_session_unavailable");
    await supabase.auth.signOut({ scope: "local" });
    return redirectTo("/connexion/admin?erreur=lien");
  }

  return redirectTo("/admin");
}
