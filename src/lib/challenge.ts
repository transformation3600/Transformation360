// Règles du Challenge Épargne 2027. Ce module reflète exactement la logique
// de la base (migrations/0002 et 0010) : la base fait foi, ce fichier sert à l'affichage.

import { YEAR_END, YEAR_START, addDays, dayOfYear, inYear, monthEnd, monthOf, monthStart, weekEnd, weekOf, weekStart } from "@/lib/dates";
import type { Enrollment, Frequency } from "@/lib/types";

export const LEVELS: Record<Frequency, number[]> = {
  daily: [25, 50, 100],
  weekly: [100, 250, 500, 1000, 1500],
  monthly: [5000, 10000, 15000, 20000],
};

export const FREQUENCY_LABEL: Record<Frequency, string> = {
  daily: "Quotidien",
  weekly: "Hebdomadaire",
  monthly: "Mensuel",
};

export const UNIT: Record<Frequency, string> = { daily: "jour", weekly: "semaine", monthly: "mois" };

export const periodCount = (f: Frequency) => (f === "daily" ? 365 : f === "weekly" ? 52 : 12);

export const periodStart = (f: Frequency, i: number) =>
  f === "daily" ? addDays(YEAR_START, i - 1) : f === "weekly" ? weekStart(i) : monthStart(i);

export const periodEnd = (f: Frequency, i: number) =>
  f === "daily" ? addDays(YEAR_START, i - 1) : f === "weekly" ? weekEnd(i) : monthEnd(i);

/** Rang de l'échéance qui contient la date (null hors de 2027). */
export const periodOf = (f: Frequency, iso: string): number | null =>
  !inYear(iso) ? null : f === "daily" ? dayOfYear(iso) : f === "weekly" ? weekOf(iso) : monthOf(iso);

/** Montant prévu = montant de départ × rang de l'échéance. */
export const expectedAmount = (base: number, index: number) => base * index;

/** Total de l'année = départ × n × (n + 1) / 2. */
export const annualTotal = (f: Frequency, base: number) => {
  const n = periodCount(f);
  return (base * n * (n + 1)) / 2;
};

/** Dernière date à laquelle une échéance peut encore être corrigée. */
export const editableUntil = (f: Frequency, i: number) =>
  i < periodCount(f) ? periodEnd(f, i + 1) : addDays(YEAR_END, 7);

export type Segment = Enrollment & { next_from: string | null };

/** Chaque niveau s'applique de sa date d'effet jusqu'au changement suivant. */
export function toSegments(enrollments: Enrollment[]): Segment[] {
  const sorted = [...enrollments].sort(
    (a, b) => a.effective_from.localeCompare(b.effective_from) || a.created_at.localeCompare(b.created_at),
  );
  return sorted.map((e, i) => ({ ...e, next_from: sorted[i + 1]?.effective_from ?? null }));
}

/** Niveau en vigueur pour une échéance donnée (ou null si aucun). */
export function levelFor(segments: Segment[], f: Frequency, i: number): Segment | null {
  const end = periodEnd(f, i);
  const found = segments.filter(
    (s) => s.frequency === f && end >= s.effective_from && (s.next_from === null || end < s.next_from),
  );
  return found.at(-1) ?? null;
}

export const currentLevel = (segments: Segment[]): Segment | null => segments.at(-1) ?? null;

export const levelLabel = (f: Frequency, base: number) =>
  f === "daily" && base === 0
    ? "Libre · au quotidien"
    : `${new Intl.NumberFormat("fr-FR").format(base)} F par ${UNIT[f]}`;

export const isFlexibleLevel = (f: Frequency, base: number) => f === "daily" && base === 0;

/** Le participant peut-il encore changer de niveau ce mois-ci ? */
export function canChangeLevel(enrollments: Enrollment[], today: string): boolean {
  if (today < YEAR_START) return true;
  if (today > YEAR_END) return false;
  const month = today.slice(0, 7);
  return !enrollments.some((e) => !e.is_initial && e.effective_from.slice(0, 7) === month);
}
