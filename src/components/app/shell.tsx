import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/lib/format";

/** Conteneur de page : une colonne lisible, centrée, respirante. */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mx-auto w-full max-w-2xl px-5 pb-36 pt-5 sm:px-6 lg:max-w-3xl lg:pb-16 lg:pt-12", className)}>{children}</div>;
}

const ROUND = "grid size-10 shrink-0 place-items-center rounded-full bg-surface text-navy ring-1 ring-inset ring-line transition-[background-color,transform] duration-200 hover:bg-brand-50 active:scale-95";

/** Grand titre à la manière d'une application native, avec ses actions à droite. */
export function PageHeader({ eyebrow, title, accent, back, action, children }: { eyebrow?: string; title: string; accent?: string; back?: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-7 animate-rise">
      {back && (
        <Link href={back} aria-label="Retour" className={cx(ROUND, "-ml-1 mb-5")}>
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
      )}
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          {eyebrow && <p className="mb-1 text-[13px] font-medium text-muted">{eyebrow}</p>}
          <h1 className="text-[30px] font-bold leading-[1.1] tracking-[-0.02em] text-navy sm:text-[36px]">
            {title}
            {accent && (
              <>
                {" "}
                <span className="font-serif text-[1.12em] font-normal italic tracking-normal text-accent">{accent}</span>
              </>
            )}
          </h1>
        </div>
        {action}
      </div>
      {children && <div className="mt-3 text-[15px] leading-relaxed text-muted">{children}</div>}
    </header>
  );
}

export function FinanceNav({ active }: { active: "reporting" | "savings" }) {
  const links = [
    { href: "/reporting", label: "Reporting", key: "reporting" },
    { href: "/epargne", label: "Épargne", key: "savings" },
  ] as const;
  return (
    <nav aria-label="Navigation Argent" className="mb-6 inline-flex rounded-full bg-surface p-1 ring-1 ring-inset ring-line lg:hidden">
      {links.map((link) => (
        <Link
          key={link.key}
          href={link.href}
          aria-current={active === link.key ? "page" : undefined}
          className={cx(
            "rounded-full px-4 py-2 text-sm font-medium transition-colors",
            active === link.key ? "bg-navy text-white" : "text-muted hover:bg-brand-50 hover:text-navy",
          )}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

export function LearningNav({ active }: { active: "video" | "library" }) {
  const links = [
    { href: "/formations", label: "Formation vidéo", key: "video" },
    { href: "/livres", label: "Bibliothèque", key: "library" },
  ] as const;
  return (
    <nav aria-label="Navigation Formation" className="mb-6 grid grid-cols-2 rounded-full bg-surface p-1 ring-1 ring-inset ring-line lg:hidden">
      {links.map((link) => (
        <Link
          key={link.key}
          href={link.href}
          aria-current={active === link.key ? "page" : undefined}
          className={cx(
            "rounded-full px-3 py-2 text-center text-sm font-medium transition-colors",
            active === link.key ? "bg-navy text-white" : "text-muted hover:bg-brand-50 hover:text-navy",
          )}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

/** Capsule « précédent / suivant » : deux liens dans une même pastille. */
export function StepPill({ prev, next }: { prev?: string; next?: string }) {
  const item = "grid h-11 w-12 place-items-center text-navy transition-[background-color,opacity] duration-200 hover:bg-brand-50 active:bg-brand-100";
  const off = "pointer-events-none opacity-25";
  return (
    <div className="flex shrink-0 overflow-hidden rounded-full bg-surface ring-1 ring-inset ring-line">
      <Link href={prev ?? "#"} aria-label="Précédent" aria-disabled={!prev} tabIndex={prev ? undefined : -1} className={cx(item, !prev && off)} scroll={false}>
        <ChevronLeft className="size-5" aria-hidden="true" />
      </Link>
      <span className="my-3 w-px bg-line" aria-hidden="true" />
      <Link href={next ?? "#"} aria-label="Suivant" aria-disabled={!next} tabIndex={next ? undefined : -1} className={cx(item, !next && off)} scroll={false}>
        <ChevronRight className="size-5" aria-hidden="true" />
      </Link>
    </div>
  );
}

/** Flèches autour d'un libellé centré (aucun JavaScript). */
export function Stepper({ prev, next, label }: { prev?: string; next?: string; label: ReactNode }) {
  const off = "pointer-events-none opacity-25";
  return (
    <div className="flex items-center justify-between gap-3">
      <Link href={prev ?? "#"} aria-label="Précédent" aria-disabled={!prev} tabIndex={prev ? undefined : -1} className={cx(ROUND, !prev && off)} scroll={false}>
        <ChevronLeft className="size-5" aria-hidden="true" />
      </Link>
      <div className="min-w-0 text-center">{label}</div>
      <Link href={next ?? "#"} aria-label="Suivant" aria-disabled={!next} tabIndex={next ? undefined : -1} className={cx(ROUND, !next && off)} scroll={false}>
        <ChevronRight className="size-5" aria-hidden="true" />
      </Link>
    </div>
  );
}

/** Section : un titre, un total à droite, puis le contenu. */
export function Section({ title, total, href, children, className }: { title: string; total?: ReactNode; href?: string; children: ReactNode; className?: string }) {
  const heading = (
    <>
      <h2 className="text-[19px] font-bold tracking-[-0.01em] text-navy">{title}</h2>
      {href && (
        <span className="grid size-5 place-items-center rounded-full bg-brand-50 text-brand transition-colors group-hover:bg-brand-100">
          <ChevronRight className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
        </span>
      )}
    </>
  );
  return (
    <section className={className}>
      <div className="mb-4 flex items-baseline justify-between gap-4">
        {href ? (
          <Link href={href} className="group flex items-center gap-2">{heading}</Link>
        ) : (
          <div className="flex items-center gap-2">{heading}</div>
        )}
        {total !== undefined && <p className="shrink-0 text-[15px] font-semibold text-muted tnum">{total}</p>}
      </div>
      {children}
    </section>
  );
}

export function Tiles({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={cx("grid grid-cols-4 gap-x-2 gap-y-5 rounded-[22px] bg-surface px-2 py-5 ring-1 ring-inset ring-line/80", className)}>{children}</ul>;
}

const TONES = {
  plain: "bg-brand-50 text-navy",
  accent: "bg-accent text-accent-ink",
  brand: "bg-brand text-white",
  ok: "bg-ok text-white",
  no: "bg-no text-white",
  ghost: "border-[1.5px] border-dashed border-muted/70 bg-transparent text-navy",
} as const;

type TileProps = {
  icon?: LucideIcon;
  glyph?: ReactNode;
  label: string;
  value?: ReactNode;
  href?: string;
  tone?: keyof typeof TONES;
  /** Arc de progression autour de la pastille, de 0 à 100. */
  progress?: number | null;
};

/** Pastille ronde : une icône, un libellé, une valeur. */
export function Tile({ icon: Icon, glyph, label, value, href, tone = "plain", progress }: TileProps) {
  const arc = progress === null || progress === undefined ? null : Math.max(0, Math.min(100, progress));
  const body = (
    <>
      <span className="relative grid size-[60px] place-items-center">
        {arc !== null && (
          <svg viewBox="0 0 60 60" className="absolute inset-0 -rotate-90" aria-hidden="true">
            <circle cx="30" cy="30" r="28.5" fill="none" stroke="var(--color-brand-100)" strokeWidth="2.5" />
            <circle cx="30" cy="30" r="28.5" fill="none" stroke="var(--color-accent)" strokeWidth="2.5" strokeLinecap="round" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - arc} className="animate-draw" style={{ ["--ring-length" as string]: 100 }} />
          </svg>
        )}
        <span className={cx("grid place-items-center rounded-full transition-transform duration-200 group-active:scale-95", arc !== null ? "size-[48px]" : "size-[56px]", TONES[tone])}>
          {Icon ? <Icon className="size-[22px]" strokeWidth={2} aria-hidden="true" /> : <span className="text-[17px] font-bold tnum">{glyph}</span>}
        </span>
      </span>
      <span className="mt-2 block w-full truncate px-0.5 text-center text-[12px] font-medium text-muted">{label}</span>
      {value !== undefined && <span className="block w-full truncate text-center text-[13px] font-semibold text-ink tnum">{value}</span>}
    </>
  );
  return (
    <li className="min-w-0">
      {href ? (
        <Link href={href} className="group flex flex-col items-center">{body}</Link>
      ) : (
        <div className="flex flex-col items-center">{body}</div>
      )}
    </li>
  );
}
