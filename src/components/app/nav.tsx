"use client";

import { BookOpen, CalendarCheck, GraduationCap, ListTodo, LogOut, PiggyBank, Trophy, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand";
import { cx } from "@/lib/format";

const TABS: Array<{ href: string; label: string; short?: string; icon: LucideIcon; match: string[]; mobileMatch?: string[]; desktopOnly?: boolean }> = [
  { href: "/aujourdhui", label: "Aujourd’hui", short: "Jour", icon: CalendarCheck, match: ["/aujourdhui", "/fiche"] },
  { href: "/planification", label: "Planification", short: "Plan", icon: ListTodo, match: ["/planification"] },
  { href: "/reporting", label: "Reporting", short: "Argent", icon: Wallet, match: ["/reporting"], mobileMatch: ["/reporting", "/epargne"] },
  { href: "/epargne", label: "Épargne", icon: PiggyBank, match: ["/epargne"] },
  { href: "/formations", label: "Formations", short: "Formation", icon: GraduationCap, match: ["/formations"], mobileMatch: ["/formations", "/livres"] },
  { href: "/plus", label: "Plus", icon: Trophy, match: ["/plus"] },
  { href: "/livres", label: "Livres", icon: BookOpen, match: ["/livres"], desktopOnly: true },
];

const isActive = (path: string, match: string[]) => match.some((m) => path === m || path.startsWith(`${m}/`));

/**
 * Barre d'onglets flottante — téléphone. Un fondu papier derrière elle évite
 * que le contenu qui défile ne vienne se mélanger aux libellés.
 */
export function TabBar() {
  const path = usePathname();
  return (
    <nav aria-label="Navigation principale" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 lg:hidden">
      <div className="absolute inset-x-0 bottom-0 h-32 bg-linear-to-t from-paper via-paper/85 to-transparent" aria-hidden="true" />
      <div className="relative px-4 pt-3 safe-bottom">
        <ul className="glass pointer-events-auto mx-auto grid max-w-[25rem] grid-cols-5 gap-1 rounded-[26px] p-1.5">
          {TABS.filter((t) => !t.desktopOnly && t.href !== "/epargne").map((t) => {
            const active = isActive(path, t.mobileMatch ?? t.match);
            return (
              <li key={t.href}>
                <Link
                  href={t.href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "group relative flex h-[54px] flex-col items-center justify-center gap-[3px] rounded-[20px] transition-[background-color,color,transform,box-shadow] duration-300 ease-expo active:scale-[0.94]",
                    active ? "bg-navy text-white shadow-[0_10px_22px_-12px_rgb(10_47_110/0.9)]" : "text-muted hover:bg-brand-50 hover:text-navy",
                  )}
                >
                  <t.icon
                    className={cx("size-[22px] transition-transform duration-300 ease-expo", active ? "-translate-y-px text-accent" : "group-hover:-translate-y-px")}
                    strokeWidth={active ? 2.2 : 1.8}
                    aria-hidden="true"
                  />
                  <span className={cx("text-[10.5px] leading-none tracking-tight", active ? "font-semibold" : "font-medium")}>{t.short ?? t.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}

/** Colonne latérale — ordinateur. */
export function SideNav({ name, onLogout }: { name: string; onLogout: () => Promise<void> }) {
  const path = usePathname();
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r border-line/60 bg-surface px-5 py-7 lg:flex">
      <Link href="/aujourdhui" className="px-2">
        <Logo tagline />
      </Link>
      <nav aria-label="Navigation principale" className="mt-10 flex-1">
        <ul className="space-y-1">
          {TABS.map((t) => {
            const active = isActive(path, t.href === "/plus" ? ["/plus"] : t.match);
            return (
              <li key={t.href}>
                <Link
                  href={t.href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition-colors",
                    active ? "bg-navy text-white" : "text-ink/75 hover:bg-brand-50 hover:text-ink",
                  )}
                >
                  <t.icon className={cx("size-5", active && "text-accent")} strokeWidth={1.8} aria-hidden="true" />
                  {t.label === "Plus" ? "Classement et profil" : t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-paper px-4 py-3">
        <p className="truncate text-sm font-semibold text-navy">{name}</p>
        <form action={onLogout}>
          <button type="submit" aria-label="Me déconnecter" className="grid size-9 place-items-center rounded-xl text-muted transition-colors hover:bg-surface hover:text-no">
            <LogOut className="size-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </aside>
  );
}
