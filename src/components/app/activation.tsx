"use client";

import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui";

/** Bandeau permanent d'un compte créé sans code : il mène à la saisie du code. */
export function ActivationBanner() {
  return (
    <div className="sticky top-0 z-20 border-b border-accent/25 bg-accent-50/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-2xl items-center gap-3 px-5 py-3 sm:px-6 lg:max-w-3xl">
        <LockKeyhole className="size-5 shrink-0 text-accent-deep" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-[13px] leading-snug text-accent-deep">
          <strong className="font-semibold">Compte non activé.</strong> <span className="max-sm:hidden">Ce que tu vois est un exemple : saisis ton code de formation pour utiliser la plateforme.</span>
          <span className="sm:hidden">Ce que tu vois est un exemple.</span>
        </p>
        <Link href="/activation" className={buttonClass({ variant: "accent", size: "sm" })}>
          Activer mon compte
        </Link>
      </div>
    </div>
  );
}

/**
 * Tant que le compte n'est pas activé, les formulaires des outils sont visibles
 * mais figés : on voit ce que la plateforme propose sans saisir un travail que
 * le serveur refuserait. Le profil reste utilisable (déconnexion, mot de passe,
 * suppression du compte).
 */
export function LockScope({ children }: { children: ReactNode }) {
  const path = usePathname();
  const open = path === "/plus" || path.startsWith("/plus/");
  return (
    <fieldset disabled={!open} className="contents">
      {children}
    </fieldset>
  );
}
