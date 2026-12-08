import { LogoLoader } from "@/components/brand";

// Ouverture de la plateforme : le logo se construit en boucle pendant que la
// session est vérifiée. Même fond que l'écran de démarrage de l'application
// installée, pour que le passage de l'un à l'autre ne se voie pas.
export default function Loading() {
  return (
    <div role="status" aria-label="Chargement de TRANSFORMATION 360" className="fixed inset-0 z-50 grid place-items-center bg-paper">
      <div className="flex animate-fade flex-col items-center">
        <LogoLoader className="size-24 sm:size-28" />
        <p className="mt-6 text-[15px] font-bold tracking-[0.06em] text-navy">
          TRANSFORMATION <span className="text-accent">360</span>
        </p>
        <p className="mt-1.5 text-xs font-medium tracking-wide text-muted">Planifier - Optimiser - Réussir</p>
      </div>
    </div>
  );
}
