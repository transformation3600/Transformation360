"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { addTransactionAction, saveSheetAction } from "@/lib/actions/participant";
import type { ActionResult, SheetPayload, Transaction } from "@/lib/types";

/**
 * Boîte d'envoi hors ligne (exigence du cahier des charges, § 7).
 * Si la connexion coupe pendant l'enregistrement d'une fiche ou d'un mouvement
 * d'argent, la saisie est gardée sur le téléphone puis envoyée au retour du
 * réseau. Les deux opérations sont idempotentes : rejouer un envoi ne crée
 * jamais de doublon (fiche = une par jour ; mouvement = identifiant du téléphone).
 */

type Pending =
  | { id: string; userId: string; kind: "sheet"; date: string; payload: SheetPayload }
  | { id: string; userId: string; kind: "tx"; payload: Transaction };

type OutboxState = {
  items: Pending[];
  flushing: boolean;
  enqueue: (item: Pending) => void;
  flush: (userId: string) => Promise<number>;
  clear: () => void;
};

const send = (item: Pending): Promise<ActionResult> =>
  item.kind === "sheet" ? saveSheetAction(item.date, item.payload) : addTransactionAction(item.payload);

export const useOutbox = create<OutboxState>()(
  persist(
    (set, get) => ({
      items: [],
      flushing: false,
      enqueue: (item) =>
        set((s) => ({
          // Une seule version en attente par fiche : la plus récente gagne.
          items: [...s.items.filter((i) => !(i.kind === "sheet" && item.kind === "sheet" && i.date === item.date && i.userId === item.userId)), item],
        })),
      flush: async (userId) => {
        if (get().flushing) return 0;
        set({ flushing: true });
        let sent = 0;
        try {
          for (const item of get().items.filter((i) => i.userId === userId)) {
            try {
              // Un refus du serveur (ex. fiche verrouillée) est définitif : on retire quand même.
              await send(item);
              set((s) => ({ items: s.items.filter((i) => i.id !== item.id) }));
              sent++;
            } catch {
              break; // toujours hors ligne : on réessaiera
            }
          }
        } finally {
          set({ flushing: false });
        }
        return sent;
      },
      clear: () => set({ items: [] }),
    }),
    { name: "t360-outbox", partialize: (s) => ({ items: s.items }) },
  ),
);

/** Tente l'envoi ; en cas de coupure réseau, met la saisie en attente. */
export async function sendOrQueue(item: Pending): Promise<ActionResult & { queued?: boolean }> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    useOutbox.getState().enqueue(item);
    return { ok: true, queued: true };
  }
  try {
    return await send(item);
  } catch {
    useOutbox.getState().enqueue(item);
    return { ok: true, queued: true };
  }
}
