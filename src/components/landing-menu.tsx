"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/brand";

type Item = { href: string; label: string };

/** Menu plein écran de la page d'accueil, réservé au mobile. */
export function LandingMenu({ main, secondary }: { main: Item[]; secondary: Item[] }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const round = "grid size-10 shrink-0 place-items-center rounded-full bg-white text-navy transition-transform active:scale-95";

  return (
    <div className="md:hidden">
      <button type="button" onClick={() => setOpen(true)} aria-label="Ouvrir le menu" aria-expanded={open} className={round}>
        <Menu className="size-5" aria-hidden="true" />
      </button>

      {open && (
        <div role="dialog" aria-modal="true" aria-label="Menu" className="fixed inset-0 z-50 flex animate-fade flex-col overflow-y-auto bg-navy px-5 pb-10 pt-6 text-white [animation-duration:200ms]">
          <div className="flex items-center justify-between">
            <LogoMark tone="light" className="size-9" />
            <button type="button" onClick={() => setOpen(false)} aria-label="Fermer le menu" className={round} autoFocus>
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
          <nav className="stagger mt-12 flex flex-col gap-6">
            {main.map((it) => (
              <Link key={it.href} href={it.href} onClick={() => setOpen(false)} className="text-[28px] font-semibold leading-tight tracking-[-0.02em]">
                {it.label}
              </Link>
            ))}
          </nav>
          <nav className="mt-12 flex flex-col gap-4 border-t border-white/15 pt-8 text-lg text-white/85">
            {secondary.map((it) => (
              <Link key={it.href} href={it.href} onClick={() => setOpen(false)}>
                {it.label}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </div>
  );
}
