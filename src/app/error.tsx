"use client";

import { Button } from "@/components/ui";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // On n'affiche jamais le détail technique d'une erreur à l'écran.
  return (
    <div className="grid min-h-[70dvh] place-items-center px-6 text-center">
      <div className="max-w-sm">
        <h1 className="text-2xl font-semibold tracking-tight text-navy">Quelque chose s’est mal passé.</h1>
        <p className="mt-2 text-muted">Vérifie ta connexion, puis réessaie.</p>
        <Button onClick={reset} className="mt-6">Réessayer</Button>
      </div>
    </div>
  );
}
