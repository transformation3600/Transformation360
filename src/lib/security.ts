import "server-only";
import { headers } from "next/headers";
import { isIpBanned, recordAbuse } from "@/lib/ban";
import { env } from "@/lib/env";
import { fingerprint, ipFromHeaders } from "@/lib/ip";
import { createAdminClient } from "@/lib/supabase/admin";

/** Adresse IP du visiteur (voir lib/ip.ts pour la règle de confiance des en-têtes). */
export async function clientIp(): Promise<string> {
  return ipFromHeaders(await headers());
}

const hash = fingerprint;

// --- Protocole anti-abus ------------------------------------------------------
// Chaque signal vaut des points ; à 10 points en une heure l'adresse est bannie
// (1 h, puis 24 h, puis 7 jours en cas de récidive). Voir migrations/0006.
export const ABUSE = { honeypot: 5, turnstile: 2, rate: 1 } as const;
export const BANNED_MESSAGE = "Trop de tentatives suspectes depuis cette connexion. L’accès est bloqué pour le moment. Réessaie plus tard.";

/** Nom du champ piège : invisible pour une personne, rempli par les robots. */
export const HONEYPOT = "t360_site";

export async function strike(reason: string, points: number): Promise<boolean> {
  return recordAbuse(await clientIp(), reason, points);
}

export async function isBanned(): Promise<boolean> {
  return isIpBanned(await clientIp());
}

/**
 * Premier contrôle d'un formulaire public : adresse bannie ou champ piège rempli.
 * Renvoie le message à afficher, ou null si tout va bien.
 */
export async function botCheck(form: FormData, scope: string): Promise<string | null> {
  if (await isBanned()) return BANNED_MESSAGE;
  const trap = form.get(HONEYPOT);
  if (typeof trap === "string" && trap.trim() !== "") {
    await strike(`honeypot:${scope}`, ABUSE.honeypot);
    return "La vérification anti-robot a échoué. Recharge la page et réessaie.";
  }
  return null;
}

/**
 * Limitation de débit persistée en base (fonctionne sur plusieurs instances
 * serverless). On ne stocke qu'une empreinte de l'IP, jamais l'IP elle-même.
 * Renvoie false quand la limite est dépassée. Un dépassement sur une limite
 * par adresse IP compte aussi comme un point d'abus.
 */
export async function rateLimit(scope: string, max: number, windowSeconds: number, subject?: string): Promise<boolean> {
  if (!env.supabaseServiceKey) return true; // développement sans clé de service
  try {
    const key = `${scope}:${hash(subject ?? (await clientIp()))}`;
    const { data, error } = await createAdminClient().rpc("check_rate_limit", {
      p_key: key,
      p_max: max,
      p_window_seconds: windowSeconds,
    });
    if (error) return true; // en cas de panne du compteur, on ne bloque pas les vrais utilisateurs
    if (data !== true && subject === undefined) await strike(`rate:${scope}`, ABUSE.rate);
    return data === true;
  } catch {
    return true;
  }
}

/** Rate limit fail-closed for authentication controls where a bypass is unsafe. */
export async function strictRateLimit(scope: string, max: number, windowSeconds: number, subject?: string): Promise<boolean> {
  if (!env.supabaseServiceKey) {
    console.error(`[${scope}] Rate limiter unavailable: SUPABASE_SERVICE_ROLE_KEY is missing.`);
    return false;
  }
  try {
    const key = `${scope}:${hash(subject ?? (await clientIp()))}`;
    const { data, error } = await createAdminClient().rpc("check_rate_limit", {
      p_key: key,
      p_max: max,
      p_window_seconds: windowSeconds,
    });
    if (error || typeof data !== "boolean") {
      console.error(`[${scope}] Rate limiter failed.`, error);
      return false;
    }
    return data;
  } catch (error) {
    console.error(`[${scope}] Rate limiter request failed.`, error);
    return false;
  }
}

/** Vérifie un jeton Cloudflare Turnstile. Désactivé tant que le secret n'est pas configuré. */
export async function verifyTurnstile(token: FormDataEntryValue | null): Promise<boolean> {
  if (!env.turnstileSecret) return true;
  if (typeof token !== "string" || token.length === 0 || token.length > 4096) return false;
  try {
    const body = new URLSearchParams({ secret: env.turnstileSecret, response: token, remoteip: await clientIp() });
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      signal: AbortSignal.timeout(8000),
    });
    const json = (await res.json()) as { success?: boolean };
    // Un jeton présent mais refusé est un signal net ; un jeton absent peut
    // simplement venir d'une connexion lente, on ne le sanctionne pas.
    if (json.success !== true) await strike("turnstile", ABUSE.turnstile);
    return json.success === true;
  } catch {
    return false;
  }
}

/** N'autorise que les redirections internes (« /chemin »), jamais vers un autre site. */
export function safeNext(value: unknown, fallback = "/"): string {
  if (typeof value !== "string" || value.length > 512) return fallback;
  // Les navigateurs retirent tabulations et retours à la ligne d'une adresse :
  // « /<tab>/site.com » deviendrait « //site.com », donc un autre site. On
  // refuse tout caractère de contrôle, puis on vérifie l'adresse une fois résolue.
  if (!value.startsWith("/") || value.startsWith("//") || /[\u0000-\u001f\u007f\\]/.test(value)) return fallback;
  try {
    const base = "https://interne.invalid";
    const url = new URL(value, base);
    if (url.origin !== base || url.pathname.startsWith("//")) return fallback;
  } catch {
    return fallback;
  }
  return value;
}

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
