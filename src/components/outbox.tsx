"use client";

import { CloudOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useOutbox } from "@/stores/outbox";

/** Renvoie les saisies en attente dès que le réseau revient, et le signale discrètement. */
export function OutboxSync({ userId }: { userId: string }) {
  const router = useRouter();
  const waiting = useOutbox((s) => s.items.filter((i) => i.userId === userId).length);
  const flush = useOutbox((s) => s.flush);

  useEffect(() => {
    const run = async () => {
      if ((await flush(userId)) > 0) router.refresh();
    };
    run();
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", run);
    return () => {
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", run);
    };
  }, [flush, router, userId]);

  if (waiting === 0) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-3 z-50 mx-auto flex w-fit animate-rise items-center gap-2 rounded-full bg-night px-4 py-2 text-xs font-medium text-white shadow-lg">
      <CloudOff className="size-3.5 text-accent" aria-hidden="true" />
      {waiting === 1 ? "1 saisie gardée sur ton téléphone" : `${waiting} saisies gardées sur ton téléphone`} — envoi dès le retour du réseau
    </div>
  );
}
