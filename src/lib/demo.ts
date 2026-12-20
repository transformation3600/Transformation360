import { expectedAmount, periodOf } from "@/lib/challenge";
import { YEAR_START, addDays } from "@/lib/dates";
import type { Enrollment, SavingsEntry, SheetObjective, Stats, Transaction } from "@/lib/types";

// Données d'exemple montrées à un compte non activé. Elles n'existent nulle part
// en base : elles donnent à voir ce que devient la plateforme quand on s'en sert,
// et disparaissent dès l'activation. Tout est calculé à partir de la date du
// jour, pour que l'exemple paraisse toujours « en cours ».

const DAYS_BACK = 9;
/** Un jour sans fiche dans l'exemple : une vraie série a parfois un trou. */
const GAP = 5;

const OBJECTIVES: SheetObjective[][] = [
  [
    { title: "Réviser le chapitre 3 de comptabilité", achievement: 90, actions: [{ label: "Relire mes notes de cours", done: true }, { label: "Refaire les deux exercices corrigés", done: true }, { label: "Préparer trois questions pour le professeur", done: false }] },
    { title: "Appeler deux clients pour ma vente de beignets", achievement: 80, actions: [{ label: "Appeler Mme Ngono avant midi", done: true }, { label: "Confirmer la commande de samedi", done: true }] },
    { title: "Marcher trente minutes", achievement: 100, actions: [{ label: "Sortir à 17 h 30", done: true }] },
  ],
  [
    { title: "Terminer mon dossier de stage", achievement: 70, actions: [{ label: "Mettre à jour mon CV", done: true }, { label: "Écrire la lettre de motivation", done: true }, { label: "Envoyer le dossier", done: false }] },
    { title: "Lire vingt pages de mon livre du mois", achievement: 100, actions: [{ label: "Lire après le dîner", done: true }] },
  ],
  [
    { title: "Préparer l’exposé de groupe", achievement: 80, actions: [{ label: "Rédiger ma partie", done: true }, { label: "Répéter à voix haute", done: false }] },
    { title: "Faire mes comptes de la semaine", achievement: 90, actions: [{ label: "Noter toutes mes dépenses", done: true }, { label: "Comparer avec mon budget", done: true }] },
    { title: "Dormir avant 22 h 30", achievement: 60, actions: [{ label: "Éteindre le téléphone à 22 h", done: false }] },
  ],
];

const LESSONS = [
  "Quand je commence par le plus difficile, le reste de la journée paraît simple.",
  "J’avance mieux avec une liste courte qu’avec dix intentions.",
  "Noter mes dépenses le soir même m’évite d’en oublier la moitié.",
];
const MOODS = ["fier", "motive", "serein"];

const filledOffsets = () => Array.from({ length: DAYS_BACK + 1 }, (_, i) => i).filter((i) => i !== GAP);
const offsetOf = (today: string, date: string) => Math.round((Date.parse(today) - Date.parse(date)) / 86_400_000);

export function demoSheet(today: string, date: string) {
  const offset = offsetOf(today, date);
  if (!filledOffsets().includes(offset)) return null;
  // Aujourd'hui : les objectifs sont posés, la soirée reste à noter.
  const objectives = OBJECTIVES[offset % OBJECTIVES.length].map((o) =>
    offset === 0 ? { ...o, achievement: null, actions: o.actions.map((a, i) => ({ ...a, done: i === 0 })) } : o,
  );
  return {
    sheet_date: date,
    lesson: offset === 0 ? "" : LESSONS[offset % LESSONS.length],
    mood: offset === 0 ? "" : MOODS[offset % MOODS.length],
    mood_note: "",
    is_complete: true,
    objectives,
  };
}

export const demoSheetDates = (today: string, from: string, to: string) =>
  new Set(filledOffsets().map((i) => addDays(today, -i)).filter((d) => d >= from && d <= to));

/** Série en cours : les jours remplis d'affilée jusqu'à aujourd'hui. */
export const demoStreak = () => GAP;

const MOVES: Array<Array<[Transaction["kind"], string, number]>> = [
  [["in", "Vente de beignets", 4500], ["out", "Transport", 600], ["out", "Déjeuner", 1000]],
  [["out", "Crédit téléphone", 500], ["out", "Photocopies du cours", 350]],
  [["in", "Argent de poche", 5000], ["out", "Transport", 600], ["out", "Farine et huile", 2200]],
  [["in", "Vente de beignets", 3800], ["out", "Déjeuner", 800]],
  [["out", "Transport", 600], ["out", "Cahier et stylos", 900], ["in", "Cours de soutien donné", 3000]],
];

export function demoTransactions(today: string, from: string, to: string): Transaction[] {
  const list: Transaction[] = [];
  for (let offset = 30; offset >= 0; offset--) {
    const date = addDays(today, -offset);
    if (date < from || date > to) continue;
    MOVES[offset % MOVES.length].forEach(([kind, label, amount], i) => {
      const n = String(offset * 10 + i).padStart(12, "0");
      list.push({ id: `00000000-0000-4000-8000-${n}`, tx_date: date, kind, label, amount, created_at: `${date}T${String(8 + i * 3).padStart(2, "0")}:00:00Z` });
    });
  }
  return list;
}

const LEVEL = { frequency: "daily", base_amount: 50 } as const;

export function demoChallenge(today: string): { enrollments: Enrollment[]; entries: SavingsEntry[] } {
  const enrollments: Enrollment[] = [
    { id: "00000000-0000-4000-8000-00000000e001", ...LEVEL, effective_from: YEAR_START, is_initial: true, created_at: `${YEAR_START}T06:00:00Z` },
  ];
  // Avant le lancement du challenge, le niveau est choisi mais rien n'est encore à marquer.
  const current = periodOf(LEVEL.frequency, today);
  const entries: SavingsEntry[] = [];
  if (current) {
    for (let index = Math.max(1, current - 20); index < current; index++) {
      const expected = expectedAmount(LEVEL.base_amount, index);
      const answer: SavingsEntry["answer"] = index % 9 === 0 ? "no" : index % 6 === 0 ? "free" : "yes";
      entries.push({ ...LEVEL, period_index: index, answer, expected_amount: expected, amount: answer === "no" ? 0 : answer === "free" ? Math.round(expected / 2) : expected });
    }
  }
  return { enrollments, entries };
}

export function demoStats(today: string): Stats {
  const { entries } = demoChallenge(today);
  const ok = entries.filter((e) => e.answer !== "no").length;
  const sheets = filledOffsets().length;
  const sheetsPct = Math.round((sheets / (DAYS_BACK + 1)) * 100);
  const savingsPct = entries.length ? Math.round((ok / entries.length) * 100) : 0;
  return {
    sheets_filled: sheets, sheets_days: DAYS_BACK + 1, sheets_pct: sheetsPct,
    savings_ok: ok, savings_due: entries.length, savings_pct: savingsPct,
    savings_total: entries.reduce((sum, e) => sum + e.amount, 0),
    score: entries.length ? Math.round((sheetsPct + savingsPct) / 2) : sheetsPct,
  };
}

/** Planification d'exemple, identique quelle que soit la semaine ou le mois ouvert. */
export const DEMO_WEEK_PLAN = {
  objectives: ["Valider mon dossier de stage", "Vendre quarante beignets", "Lire soixante pages", "Faire trois séances de sport"],
  resolutions: ["Écrire mes objectifs avant 7 h", "Noter chaque dépense le soir même"],
  book_title: "Père riche, père pauvre",
  book_author: "Robert Kiyosaki",
  book_reason: "Pour mieux distinguer ce qui me rapporte de ce qui me coûte.",
  review_feeling: "Fatigué en milieu de semaine, mais fier d’avoir tenu mes matinées.",
  review_learned: "Préparer ma journée la veille me fait gagner une heure le matin.",
  review_achievement: 80,
  review_lessons: "Ne pas dépasser quatre objectifs par semaine.",
};

export const DEMO_MONTH_PLAN = {
  objectives: ["Obtenir mon stage", "Épargner chaque jour sans exception", "Doubler mes ventes du samedi"],
  books: ["Père riche, père pauvre", "Les 7 habitudes de ceux qui réalisent tout ce qu’ils entreprennent"],
  trainings: ["Gérer son budget personnel", "Parler en public"],
  review_feeling: "Un mois chargé, mais je vois enfin où part mon argent.",
  review_learned: "La régularité compte plus que les grands efforts.",
  review_achievement: 70,
  review_lessons: "Planifier le mois suivant dès le dernier dimanche.",
};
