import { NextResponse, type NextRequest } from "next/server";
import { grantAdminMagicSession, logAdminMagicLinkFailure } from "@/lib/admin-auth";
import { env } from "@/lib/env";
import { clientIp, strictRateLimit } from "@/lib/security";
import { createClient } from "@/lib/supabase/server";

function redirectTo(request: NextRequest, path: string) {
  const response = NextResponse.redirect(new URL(path, request.nextUrl.origin), 303);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function isValidTokenHash(value: FormDataEntryValue | string | null): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 4096;
}

function renderConfirmationPage(tokenHash: string) {
  const escapedTokenHash = tokenHash.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!);

  return new NextResponse(`<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="referrer" content="strict-origin">
    <title>Confirmer la connexion · TRANSFORMATION 360</title>
  </head>
  <body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#f3f5f9;color:#142744;font-family:Arial,Helvetica,sans-serif">
    <main style="width:calc(100% - 32px);max-width:420px;box-sizing:border-box;padding:32px;background:#fff;border:1px solid #e5eaf1;border-radius:20px">
      <p style="margin:0 0 12px;color:#0a2f6e;font-size:14px;font-weight:700;letter-spacing:.08em">TRANSFORMATION 360</p>
      <h1 style="margin:0 0 12px;color:#0a2f6e;font-size:24px">Confirme ta connexion</h1>
      <p style="margin:0;color:#43516a;font-size:15px;line-height:1.6">Clique sur le bouton pour ouvrir ta session administrateur. Ce lien ne peut être utilisé qu’une seule fois.</p>
      <form method="post" action="/auth/admin-magic" style="margin-top:24px">
        <input type="hidden" name="token_hash" value="${escapedTokenHash}">
        <button type="submit" style="width:100%;padding:14px 18px;border:0;border-radius:10px;background:#ff914d;color:#351b08;font-size:15px;font-weight:700;cursor:pointer">Confirmer et continuer</button>
      </form>
      <p style="margin:18px 0 0;color:#71809a;font-size:12px;line-height:1.6">Si tu n’as pas demandé ce lien, ferme cette page.</p>
    </main>
  </body>
</html>`, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      "Content-Type": "text/html; charset=utf-8",
      // Pas « no-referrer » : le navigateur enverrait alors « Origin: null » avec
      // le formulaire, et le contrôle d’origine du POST refuserait la connexion.
      "Referrer-Policy": "strict-origin",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  if (!isValidTokenHash(tokenHash) || type !== "email") {
    const ip = await clientIp();
    await logAdminMagicLinkFailure(ip, "invalid_link_parameters");
    return redirectTo(request, "/connexion/admin?erreur=lien");
  }
  return renderConfirmationPage(tokenHash);
}

export async function POST(request: NextRequest) {
  const ip = await clientIp();
  const origin = request.headers.get("origin");
  // Derrière un proxy, l’origine vue par le serveur peut différer de l’adresse
  // publique : l’origine admin configurée fait aussi foi.
  if (!origin || (origin !== request.nextUrl.origin && origin !== env.adminSiteUrl)) {
    await logAdminMagicLinkFailure(ip, "invalid_origin");
    return new NextResponse("Forbidden", { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  if (!(await strictRateLimit("admin-magic-callback-ip", 20, 900))) {
    await logAdminMagicLinkFailure(ip, "rate_limited");
    return redirectTo(request, "/connexion/admin?erreur=lien");
  }

  const contentType = request.headers.get("content-type")?.split(";")[0].trim();
  const contentLength = Number(request.headers.get("content-length"));
  if (contentType !== "application/x-www-form-urlencoded"
      || !Number.isSafeInteger(contentLength) || contentLength < 1 || contentLength > 8192) {
    await logAdminMagicLinkFailure(ip, "invalid_link_parameters");
    return redirectTo(request, "/connexion/admin?erreur=lien");
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch (error) {
    console.error("Could not parse an admin magic-link confirmation form.", error);
    await logAdminMagicLinkFailure(ip, "invalid_link_parameters");
    return redirectTo(request, "/connexion/admin?erreur=lien");
  }
  const tokenHash = form.get("token_hash");
  if (!isValidTokenHash(tokenHash)) {
    await logAdminMagicLinkFailure(ip, "invalid_link_parameters");
    return redirectTo(request, "/connexion/admin?erreur=lien");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
  if (error || !data.user) {
    await logAdminMagicLinkFailure(ip, "invalid_or_expired");
    return redirectTo(request, "/connexion/admin?erreur=lien");
  }

  const { data: claims, error: claimsError } = await supabase.auth.getClaims();
  const sessionId = claims?.claims?.session_id;
  if (claimsError || typeof sessionId !== "string" || !(await grantAdminMagicSession(data.user.id, sessionId))) {
    await logAdminMagicLinkFailure(ip, "not_authorized_or_session_unavailable");
    await supabase.auth.signOut({ scope: "local" });
    return redirectTo(request, "/connexion/admin?erreur=lien");
  }

  return redirectTo(request, "/admin");
}
