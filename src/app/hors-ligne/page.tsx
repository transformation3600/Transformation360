import type { Metadata } from "next";
import { LogoMark } from "@/components/brand";

export const metadata: Metadata = { title: "Hors ligne" };

export default function Page() {
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div className="max-w-sm">
        <LogoMark className="mx-auto size-14" />
        <h1 className="mt-6 text-3xl font-semibold tracking-tight text-navy">Pas de connexion.</h1>
        <p className="mt-3 text-muted">Tes saisies en cours sont gardées sur ton téléphone. Cette page se rechargera dès le retour du réseau.</p>
        <a href="/aujourdhui" className="mt-8 inline-flex h-12 items-center rounded-control bg-brand px-6 text-sm font-semibold text-white">
          Réessayer
        </a>
      </div>
    </div>
  );
}
