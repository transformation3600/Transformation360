import "server-only";

// Titre et description d'une vidéo YouTube, lus sur la page publique de la
// vidéo. Aucune clé d'API : seul l'identifiant de la vidéo est envoyé à YouTube.
// La lecture de la page est fragile par nature (YouTube peut en changer le
// format) : en cas d'échec on se rabat sur oEmbed, qui ne donne que le titre.

export type YoutubeMeta = { title: string; description: string };

const ID = /^[A-Za-z0-9_-]{11}$/;
const JSON_STRING = String.raw`((?:[^"\\]|\\.)*)`;
const TITLE = new RegExp(String.raw`"videoDetails":\{"videoId":"[A-Za-z0-9_-]{11}","title":"` + JSON_STRING + `"`);
const DESCRIPTION = new RegExp(`"shortDescription":"` + JSON_STRING + `"`);
const MAX_PAGE_BYTES = 4_000_000;

function decode(raw: string | undefined): string {
  if (raw === undefined) return "";
  try {
    const value: unknown = JSON.parse(`"${raw}"`);
    return typeof value === "string" ? value : "";
  } catch {
    return "";
  }
}

/** Coupe proprement un texte trop long, sur un espace, avec des points de suspension. */
export function clip(text: string, max: number): string {
  const clean = text.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

async function fromWatchPage(id: string): Promise<YoutubeMeta | null> {
  const res = await fetch(`https://www.youtube.com/watch?v=${id}&hl=fr`, {
    headers: {
      "accept-language": "fr-FR,fr;q=0.9",
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
      // Évite la page de consentement servie aux serveurs situés en Europe.
      cookie: "SOCS=CAI; CONSENT=YES+1",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok || new URL(res.url).hostname !== "www.youtube.com") return null;
  const html = (await res.text()).slice(0, MAX_PAGE_BYTES);
  const title = decode(html.match(TITLE)?.[1]);
  if (!title) return null;
  return { title, description: decode(html.match(DESCRIPTION)?.[1]) };
}

async function fromOembed(id: string): Promise<YoutubeMeta | null> {
  const target = encodeURIComponent(`https://www.youtube.com/watch?v=${id}`);
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${target}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
  if (!res.ok) return null;
  const data: unknown = await res.json();
  const title = typeof data === "object" && data !== null && "title" in data && typeof data.title === "string" ? data.title : "";
  return title ? { title, description: "" } : null;
}

/** Titre et description de la vidéo, ou null si YouTube ne répond pas ou si la vidéo est introuvable. */
export async function fetchYoutubeMeta(id: string): Promise<YoutubeMeta | null> {
  if (!ID.test(id)) return null;
  try {
    const page = await fromWatchPage(id);
    if (page) return page;
  } catch {
    // On tente oEmbed ci-dessous.
  }
  try {
    return await fromOembed(id);
  } catch {
    return null;
  }
}
