import { createHash } from "node:crypto";

// Identification du visiteur par son adresse IP. Ce module ne dépend de rien
// d'autre : il sert à la fois au proxy et aux actions serveur.

/** Empreinte d'une valeur : on ne stocke jamais une adresse IP en clair. */
export const fingerprint = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 32);

/**
 * Adresse IP du visiteur. L'en-tête cf-connecting-ip n'est cru que si l'origine
 * est verrouillée sur Cloudflare (ORIGIN_SECRET) : sinon n'importe qui pourrait
 * l'inventer pour contourner la limitation de débit. À défaut, on prend l'IP
 * vue par Vercel, que le client ne peut pas falsifier.
 */
export function ipFromHeaders(h: Headers): string {
  const viaCloudflare = process.env.ORIGIN_SECRET ? h.get("cf-connecting-ip") : null;
  return viaCloudflare ?? h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "0.0.0.0";
}

/** Machine locale ou adresse inconnue : jamais sanctionnée (développement, sondes internes). */
export const isLocalIp = (ip: string) => ip === "0.0.0.0" || ip === "::1" || ip === "::ffff:127.0.0.1" || ip.startsWith("127.");
