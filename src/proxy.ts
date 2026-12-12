import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isIpBanned } from "@/lib/ban";
import { ipFromHeaders } from "@/lib/ip";

/**
 * Proxy (ex-middleware) — exécuté avant chaque page.
 *  0. Refuse les adresses IP bannies par le protocole anti-abus (lib/ban.ts).
 *  1. Pose une Content-Security-Policy stricte avec un nonce unique par requête.
 *  2. Rafraîchit la session Supabase (cookies HttpOnly).
 *  3. Premier filtre de routage : pas de session → pas d'espace privé.
 *
 * Le contrôle fin par rôle (participant / admin / super-admin / suspendu) est
 * fait côté serveur dans lib/dal.ts, puis par la RLS en base. Trois couches.
 */

const PRIVATE = ["/bienvenue", "/aujourdhui", "/fiche", "/planification", "/reporting", "/epargne", "/formations", "/livres", "/plus", "/admin", "/activation"];
const GUEST_ONLY = ["/connexion", "/inscription", "/mot-de-passe-oublie"];

const matches = (path: string, list: string[]) => list.some((p) => path === p || path.startsWith(`${p}/`));

function buildCsp(nonce: string) {
  const dev = process.env.NODE_ENV !== "production";
  const supabase = process.env.SUPABASE_URL ?? "";
  const r2Origin = process.env.R2_ACCOUNT_ID && /^[a-f0-9]{32}$/i.test(process.env.R2_ACCOUNT_ID)
    ? `https://${process.env.R2_ACCOUNT_ID.toLowerCase()}.r2.cloudflarestorage.com`
    : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    // Miniatures et lecteur des formations : YouTube uniquement.
    "img-src 'self' data: blob: https://i.ytimg.com",
    "font-src 'self'",
    `connect-src 'self' https://challenges.cloudflare.com${r2Origin ? ` ${r2Origin}` : ""}${dev ? " ws: wss:" : ""}`,
    "frame-src 'self' https://challenges.cloudflare.com https://www.youtube-nocookie.com",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    `form-action 'self' ${supabase} https://accounts.google.com`.trim(),
    "frame-ancestors 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

/**
 * Verrou d'origine. Quand ORIGIN_SECRET est défini, seules les requêtes passées
 * par Cloudflare (qui ajoute l'en-tête x-origin-secret via une règle de
 * transformation) sont acceptées : impossible de contourner le pare-feu en
 * visant directement l'adresse *.vercel.app.
 */
function fromTrustedEdge(request: NextRequest) {
  const secret = process.env.ORIGIN_SECRET;
  if (!secret) return true;
  const given = request.headers.get("x-origin-secret") ?? "";
  if (given.length !== secret.length) return false;
  let diff = 0;
  for (let i = 0; i < secret.length; i++) diff |= given.charCodeAt(i) ^ secret.charCodeAt(i);
  return diff === 0;
}

export async function proxy(request: NextRequest) {
  if (!fromTrustedEdge(request)) return new NextResponse("Forbidden", { status: 403 });
  // Adresse bannie : refus immédiat, pages et API comprises.
  if (await isIpBanned(ipFromHeaders(request.headers))) {
    return new NextResponse("Accès temporairement bloqué : trop de tentatives suspectes depuis cette connexion. Réessaie plus tard.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "retry-after": "3600" },
    });
  }
  // Les routes /api font leur propre contrôle d'accès ; pas de session ni de CSP ici.
  if (request.nextUrl.pathname.startsWith("/api/")) return NextResponse.next();

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  let response = NextResponse.next({ request: { headers: requestHeaders } });
  const path = request.nextUrl.pathname;
  let signedIn = false;

  if (process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY) {
    const supabase = createServerClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request: { headers: requestHeaders } });
          for (const { name, value, options } of list) {
            response.cookies.set(name, value, {
              ...options,
              httpOnly: true,
              secure: process.env.NODE_ENV === "production",
              sameSite: "lax",
              path: "/",
            });
          }
        },
      },
    });
    // Vérifie la signature du jeton et le renouvelle s'il a expiré.
    const { data } = await supabase.auth.getClaims();
    signedIn = Boolean(data?.claims?.sub);
  }

  const redirectTo = (pathname: string, withNext = false) => {
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    url.search = "";
    if (withNext && path !== "/") url.searchParams.set("next", path);
    const res = NextResponse.redirect(url);
    // On conserve les cookies de session éventuellement renouvelés.
    for (const c of response.cookies.getAll()) res.cookies.set(c);
    return res;
  };

  if (!signedIn && matches(path, PRIVATE)) {
    return path === "/admin" || path.startsWith("/admin/")
      ? redirectTo("/connexion/admin")
      : redirectTo("/connexion", true);
  }
  if (signedIn && path !== "/connexion/code-admin" && path !== "/connexion/admin" && matches(path, GUEST_ONLY)) {
    return redirectTo("/aujourdhui");
  }

  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|icons|sw.js|manifest.webmanifest|favicon.ico|robots.txt).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
