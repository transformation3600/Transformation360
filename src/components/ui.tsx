import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "@/lib/format";

// Primitives d'interface. Aucune n'a d'état : elles se rendent côté serveur
// et n'ajoutent pas de JavaScript au téléphone.

const BTN =
  "inline-flex select-none items-center justify-center gap-2 rounded-control font-semibold transition-[transform,background-color,color,opacity] duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50";

const VARIANTS = {
  primary: "bg-brand text-white hover:brightness-110",
  accent: "bg-accent text-accent-ink hover:brightness-95",
  soft: "bg-brand-50 text-navy hover:bg-brand-100",
  outline: "border border-line bg-surface text-ink hover:border-brand/40",
  ghost: "text-navy hover:bg-brand-50",
  danger: "bg-no-50 text-no hover:bg-no/15",
  light: "bg-white/12 text-white ring-1 ring-inset ring-white/20 hover:bg-white/20",
} as const;

const SIZES = {
  lg: "h-14 px-6 text-[15px]",
  md: "h-12 px-5 text-sm",
  sm: "h-10 px-4 text-[13px]",
} as const;

type Look = { variant?: keyof typeof VARIANTS; size?: keyof typeof SIZES; block?: boolean };

export const buttonClass = ({ variant = "primary", size = "md", block }: Look = {}) =>
  cx(BTN, VARIANTS[variant], SIZES[size], block && "w-full");

export function Button({ variant, size, block, className, ...props }: ComponentProps<"button"> & Look) {
  return <button {...props} className={cx(buttonClass({ variant, size, block }), className)} />;
}

export function LinkButton({ variant, size, block, className, ...props }: ComponentProps<typeof Link> & Look) {
  return <Link {...props} className={cx(buttonClass({ variant, size, block }), className)} />;
}

export function Card({ className, tone = "surface", ...props }: ComponentProps<"section"> & { tone?: "surface" | "brand" | "night" | "accent" | "flat" }) {
  return (
    <section
      {...props}
      className={cx(
        "rounded-card p-5 sm:p-6",
        tone === "surface" && "border border-line/60 bg-surface",
        tone === "flat" && "border border-line/60 bg-surface",
        tone === "brand" && "bg-brand text-white",
        tone === "night" && "bg-night text-white",
        tone === "accent" && "bg-accent-50 text-accent-deep",
        className,
      )}
    />
  );
}

export function CardTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx("mb-4 flex items-center justify-between gap-3", className)}>
      <h2 className="text-[17px] font-semibold tracking-tight text-navy">{children}</h2>
      {action}
    </div>
  );
}

const BADGES = {
  ok: "bg-ok-50 text-ok",
  no: "bg-no-50 text-no",
  accent: "bg-accent-50 text-accent-deep",
  brand: "bg-brand-50 text-brand",
  mute: "bg-paper text-muted",
} as const;

export function Badge({ tone = "brand", className, ...props }: ComponentProps<"span"> & { tone?: keyof typeof BADGES }) {
  return <span {...props} className={cx("inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold tnum", BADGES[tone], className)} />;
}

export function Progress({ value, tone = "accent", className }: { value: number; tone?: "accent" | "brand" | "ok" | "light"; className?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-valuenow={v}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cx("h-2 overflow-hidden rounded-full", tone === "light" ? "bg-white/20" : "bg-brand-50", className)}
    >
      <div
        className={cx(
          "h-full origin-left animate-grow rounded-full",
          tone === "accent" && "bg-accent",
          tone === "brand" && "bg-brand",
          tone === "ok" && "bg-ok",
          tone === "light" && "bg-accent",
        )}
        style={{ width: `${v}%` }}
      />
    </div>
  );
}

/** Anneau de progression — la signature visuelle « 360 » de l'application. */
export function Ring({ value, size = 132, stroke = 10, tone = "light", children }: { value: number; size?: number; stroke?: number; tone?: "light" | "brand"; children?: ReactNode }) {
  const v = Math.max(0, Math.min(100, value));
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} stroke={tone === "light" ? "rgb(255 255 255 / 0.16)" : "var(--color-brand-100)"} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          stroke="#ff914d"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - v / 100)}
          className="animate-draw"
          style={{ ["--ring-length" as string]: length }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

export function Stat({ label, value, tone = "surface", hint, className }: { label: string; value: ReactNode; tone?: "surface" | "brand" | "night"; hint?: ReactNode; className?: string }) {
  const dark = tone !== "surface";
  return (
    <div
      className={cx(
        "rounded-3xl p-4",
        tone === "surface" && "border border-line/60 bg-surface",
        tone === "brand" && "bg-brand text-white",
        tone === "night" && "bg-night text-white",
        className,
      )}
    >
      <p className={cx("text-xs font-medium", dark ? "text-white/70" : "text-muted")}>{label}</p>
      <p className="mt-1 text-[22px] font-bold leading-tight tracking-tight tnum">{value}</p>
      {hint && <p className={cx("mt-0.5 text-xs", dark ? "text-white/60" : "text-faint")}>{hint}</p>}
    </div>
  );
}

/** Onglets rendus comme des liens : fonctionnent sans JavaScript. */
export function Segmented({ items, current, tone = "paper" }: { items: Array<{ href: string; label: string; key: string }>; current: string; tone?: "paper" | "accent" }) {
  return (
    <nav className={cx("grid gap-1 rounded-2xl p-1", tone === "paper" ? "bg-brand-50" : "bg-accent-50")} style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((it) => (
        <Link
          key={it.key}
          href={it.href}
          scroll={false}
          aria-current={it.key === current ? "page" : undefined}
          className={cx(
            "rounded-xl px-3 py-2.5 text-center text-sm font-medium transition-colors",
            it.key === current ? "bg-surface font-semibold text-brand shadow-sm" : "text-ink/70 hover:text-ink",
          )}
        >
          {it.label}
        </Link>
      ))}
    </nav>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-3xl border border-dashed border-line px-5 py-8 text-center">
      <p className="font-semibold text-navy">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "brand", children, className }: { tone?: "brand" | "accent" | "ok" | "no"; children: ReactNode; className?: string }) {
  return (
    <p
      role={tone === "no" ? "alert" : "status"}
      className={cx(
        "rounded-2xl px-4 py-3 text-sm leading-relaxed",
        tone === "brand" && "bg-brand-50 text-navy",
        tone === "accent" && "bg-accent-50 text-accent-deep",
        tone === "ok" && "bg-ok-50 text-ok",
        tone === "no" && "bg-no-50 text-no",
        className,
      )}
    >
      {children}
    </p>
  );
}
