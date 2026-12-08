import { ImageResponse } from "next/og";

// Icônes de l'application (écran d'accueil, notifications) générées à partir
// du logo vectoriel — une seule source de vérité, aucune image à maintenir.

const SIZES = new Set([96, 180, 192, 512]);

export async function GET(_: Request, ctx: RouteContext<"/pwa-icon/[size]">) {
  const { size: raw } = await ctx.params;
  const size = Number(raw);
  if (!SIZES.has(size)) return new Response("Not found", { status: 404 });
  const mark = Math.round(size * 0.62);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#004aad" }}>
        <svg width={mark} height={mark} viewBox="0 0 48 48">
          <path d="M31.5 8.2A17.5 17.5 0 1 0 41 28.6" fill="none" stroke="#ffffff" strokeWidth="4.6" strokeLinecap="round" />
          <path d="M40.4 7.6 46.8 19H34z" fill="#ff914d" />
          <rect x="14.2" y="25.5" width="4.6" height="8" rx="1.4" fill="#ffffff" />
          <rect x="21" y="21.5" width="4.6" height="12" rx="1.4" fill="#ffffff" />
          <rect x="27.8" y="16.5" width="4.6" height="17" rx="1.4" fill="#ff914d" />
        </svg>
      </div>
    ),
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=31536000, immutable" } },
  );
}
