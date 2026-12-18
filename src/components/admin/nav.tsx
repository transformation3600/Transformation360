"use client";

import { Bell, BookOpen, GraduationCap, KeyRound, LayoutDashboard, LineChart, LogOut, ScrollText, ShieldAlert, ShieldCheck, Trophy, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand";
import { cx } from "@/lib/format";

type NavLink = { href: string; label: string; icon: LucideIcon; group: string; superOnly?: boolean };

const LINKS: NavLink[] = [
  { href: "/admin", label: "Accueil", icon: LayoutDashboard, group: "Pilotage" },
  { href: "/admin/suivi", label: "Suivi", icon: LineChart, group: "Pilotage" },
  { href: "/admin/classement", label: "Classement", icon: Trophy, group: "Pilotage" },
  { href: "/admin/comptes", label: "Comptes", icon: Users, group: "Participants" },
  { href: "/admin/codes", label: "Codes", icon: KeyRound, group: "Participants" },
  { href: "/admin/rappels", label: "Rappels", icon: Bell, group: "Participants" },
  { href: "/admin/formations", label: "Formations", icon: GraduationCap, group: "Contenus" },
  { href: "/admin/livres", label: "Livres", icon: BookOpen, group: "Contenus" },
  { href: "/admin/equipe", label: "Équipe", icon: ShieldCheck, group: "Réglages", superOnly: true },
  { href: "/admin/securite", label: "Sécurité", icon: ShieldAlert, group: "Réglages", superOnly: true },
  { href: "/admin/journal", label: "Journal", icon: ScrollText, group: "Réglages", superOnly: true },
];

export function AdminNav({ name, isSuper, onLogout }: { name: string; isSuper: boolean; onLogout: () => Promise<void> }) {
  const path = usePathname();
  const links = LINKS.filter((l) => !l.superOnly || isSuper);
  const active = (href: string) => (href === "/admin" ? path === "/admin" : path === href || path.startsWith(`${href}/`));
  const groups = [...new Set(links.map((l) => l.group))].map((group) => ({ group, items: links.filter((l) => l.group === group) }));

  return (
    <>
      {/* Téléphone : bandeau + onglets */}
      <header className="bg-night px-4 pb-4 pt-5 text-white lg:hidden">
        <div className="flex items-center justify-between">
          <Logo tone="light" />
          <form action={onLogout}>
            <button type="submit" aria-label="Me déconnecter" className="grid size-10 place-items-center rounded-xl bg-white/10">
              <LogOut className="size-4" aria-hidden="true" />
            </button>
          </form>
        </div>
        <p className="mt-3 text-sm text-white/60">Espace administration</p>
        <nav aria-label="Administration" className="-mx-4 mt-4 overflow-x-auto px-4 [scrollbar-width:none]">
          <ul className="flex w-max gap-1.5">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={active(l.href) ? "page" : undefined}
                  className={cx("flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium transition-colors", active(l.href) ? "bg-white text-navy" : "bg-white/10 text-white/80")}
                >
                  <l.icon className={cx("size-4", active(l.href) && "text-brand")} strokeWidth={1.9} aria-hidden="true" />
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      {/* Ordinateur : colonne latérale */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col bg-night px-5 py-7 text-white lg:flex">
        <Link href="/admin" className="px-2">
          <Logo tone="light" />
        </Link>
        <p className="mt-2 px-2 text-xs text-white/50">Espace administration</p>
        <nav aria-label="Administration" className="-mx-2 mt-7 flex-1 space-y-5 overflow-y-auto px-2 [scrollbar-width:none]">
          {groups.map(({ group, items }) => (
            <div key={group}>
              <p className="px-4 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/40">{group}</p>
              <ul className="space-y-0.5">
                {items.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      aria-current={active(l.href) ? "page" : undefined}
                      className={cx("flex items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium transition-colors", active(l.href) ? "bg-white text-navy" : "text-white/70 hover:bg-white/10 hover:text-white")}
                    >
                      <l.icon className={cx("size-5", active(l.href) && "text-brand")} strokeWidth={1.8} aria-hidden="true" />
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-white/[0.07] px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{name}</p>
            <p className="text-[11px] text-white/50">{isSuper ? "Super-administrateur" : "Administrateur"}</p>
          </div>
          <form action={onLogout}>
            <button type="submit" aria-label="Me déconnecter" className="grid size-9 place-items-center rounded-xl text-white/60 hover:bg-white/10 hover:text-white">
              <LogOut className="size-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
