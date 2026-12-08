import { fingerprint, isLocalIp } from "@/lib/ip";

// Protocole de bannissement, côté serveur (voir supabase/migrations/0006).
// Le proxy appelle isIpBanned() avant chaque page : une adresse bannie reçoit
// un refus avant même que l'application ne s'exécute.

const URL_ = () => process.env.SUPABASE_URL ?? "";
const KEY = () => process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

// Petit cache par instance : on n'interroge pas la base à chaque requête.
const cache = new Map<string, { banned: boolean; until: number }>();
const TTL_OK = 30_000;
const TTL_BANNED = 60_000;

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T | null> {
  if (!URL_() || !KEY()) return null;
  try {
    const res = await fetch(`${URL_()}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: KEY(), authorization: `Bearer ${KEY()}`, "content-type": "application/json" },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(2500),
      cache: "no-store",
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null; // base injoignable : on ne bloque pas les vrais utilisateurs
  }
}

export async function isIpBanned(ip: string): Promise<boolean> {
  if (isLocalIp(ip)) return false;
  const key = fingerprint(ip);
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.banned;
  const banned = (await rpc<boolean>("is_ip_banned", { p_ip_hash: key })) === true;
  if (cache.size > 5000) cache.clear();
  cache.set(key, { banned, until: Date.now() + (banned ? TTL_BANNED : TTL_OK) });
  return banned;
}

/** Ajoute des points d'abus à une adresse. Renvoie true si elle vient d'être bannie. */
export async function recordAbuse(ip: string, reason: string, points: number): Promise<boolean> {
  if (isLocalIp(ip)) return false;
  const key = fingerprint(ip);
  const banned = (await rpc<boolean>("record_abuse", { p_ip_hash: key, p_reason: reason, p_points: points })) === true;
  if (banned) cache.set(key, { banned: true, until: Date.now() + TTL_BANNED });
  return banned;
}

export function forgetBan(ipHash: string) {
  cache.delete(ipHash);
}
