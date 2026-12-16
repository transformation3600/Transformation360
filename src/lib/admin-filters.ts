import { levelLabel } from "@/lib/challenge";
import type { AdminParticipant } from "@/lib/types";

export type SuiviFilters = { session: string; pays: string; ville: string; niveau: string; tri: string };

const one = (v: unknown) => (typeof v === "string" ? v.slice(0, 120) : "");

export const readFilters = (params: Record<string, unknown>): SuiviFilters => ({
  session: one(params.session), pays: one(params.pays), ville: one(params.ville), niveau: one(params.niveau), tri: one(params.tri),
});

export const levelKey = (p: AdminParticipant) => (p.level_frequency && p.level_base !== null ? `${p.level_frequency}-${p.level_base}` : "");
export const levelText = (p: AdminParticipant) => (p.level_frequency && p.level_base !== null ? levelLabel(p.level_frequency, p.level_base) : "Aucun niveau");

/** Filtres et tri du suivi, partagés par l'écran et l'export tableur. */
export function applyFilters(people: AdminParticipant[], f: SuiviFilters): AdminParticipant[] {
  const list = people.filter(
    (p) => (!f.session || p.code === f.session) && (!f.pays || p.country === f.pays) && (!f.ville || (p.city ?? "") === f.ville) && (!f.niveau || levelKey(p) === f.niveau),
  );
  if (f.tri === "haut") list.sort((a, b) => b.score - a.score);
  else if (f.tri === "bas") list.sort((a, b) => a.score - b.score);
  return list;
}
