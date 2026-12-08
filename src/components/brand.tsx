import { cx } from "@/lib/format";

/**
 * Le logo : un cercle (les 360° d'une transformation complète) qui s'ouvre vers
 * le haut par une flèche, et trois barres qui montent — Planifier, Optimiser, Réussir.
 */
export function LogoMark({ className, tone = "brand" }: { className?: string; tone?: "brand" | "light" }) {
  const main = tone === "light" ? "#ffffff" : "#004aad";
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path d="M31.5 8.2A17.5 17.5 0 1 0 41 28.6" fill="none" stroke={main} strokeWidth="4.6" strokeLinecap="round" />
      <path d="M40.4 7.6 46.8 19H34z" fill="#ff914d" />
      <rect x="14.2" y="25.5" width="4.6" height="8" rx="1.4" fill={main} />
      <rect x="21" y="21.5" width="4.6" height="12" rx="1.4" fill={main} />
      <rect x="27.8" y="16.5" width="4.6" height="17" rx="1.4" fill="#ff914d" />
    </svg>
  );
}

export function Logo({ tone = "brand", className, tagline = false }: { tone?: "brand" | "light"; className?: string; tagline?: boolean }) {
  return (
    <span className={cx("inline-flex items-center gap-2.5", className)}>
      <LogoMark tone={tone} className="size-9 shrink-0" />
      <span className="flex flex-col leading-none">
        <span className={cx("whitespace-nowrap text-[15px] font-bold tracking-[0.06em]", tone === "light" ? "text-white" : "text-navy")}>
          TRANSFORMATION <span className="text-accent">360</span>
        </span>
        {tagline && (
          <span className={cx("mt-1 text-[10.5px] font-medium tracking-wide", tone === "light" ? "text-white/70" : "text-muted")}>
            Planifier - Optimiser - Réussir
          </span>
        )}
      </span>
    </span>
  );
}

/**
 * Le logo qui se construit en boucle (voir .loader dans globals.css). Sans
 * JavaScript : il tourne dès le premier octet, avant même l'hydratation.
 */
export function LogoLoader({ className, tone = "brand" }: { className?: string; tone?: "brand" | "light" }) {
  const main = tone === "light" ? "#ffffff" : "#004aad";
  return (
    <svg viewBox="0 0 48 48" className={cx("loader", className)} aria-hidden="true">
      <path d="M31.5 8.2A17.5 17.5 0 1 0 41 28.6" fill="none" stroke={main} strokeWidth="4.6" strokeLinecap="round" pathLength="1" className="loader-ring" />
      <rect x="14.2" y="25.5" width="4.6" height="8" rx="1.4" fill={main} className="loader-bar loader-bar-1" />
      <rect x="21" y="21.5" width="4.6" height="12" rx="1.4" fill={main} className="loader-bar loader-bar-2" />
      <rect x="27.8" y="16.5" width="4.6" height="17" rx="1.4" fill="#ff914d" className="loader-bar loader-bar-3" />
      <path d="M40.4 7.6 46.8 19H34z" fill="#ff914d" className="loader-arrow" />
    </svg>
  );
}
