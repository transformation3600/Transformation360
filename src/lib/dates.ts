// Toutes les dates « métier » sont des chaînes AAAA-MM-JJ à l'heure de Douala /
// Yaoundé (UTC+1, sans heure d'été). On ne manipule jamais de Date locale.

const WAT_OFFSET_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
export const YEAR = 2027;
export const YEAR_START = "2027-01-01";
export const YEAR_END = "2027-12-31";

const toUTC = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const fromUTC = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const todayWAT = () => fromUTC(Date.now() + WAT_OFFSET_MS);

/** Heure courante à Douala, en minutes depuis minuit. */
export const minutesNowWAT = () => {
  const d = new Date(Date.now() + WAT_OFFSET_MS);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};

export const isIsoDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(toUTC(v)) && fromUTC(toUTC(v)) === v;

export const addDays = (iso: string, n: number) => fromUTC(toUTC(iso) + n * DAY_MS);
export const diffDays = (a: string, b: string) => Math.round((toUTC(a) - toUTC(b)) / DAY_MS);
export const weekdayOf = (iso: string) => new Date(toUTC(iso)).getUTCDay(); // 0 = dimanche

const fmt = (opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...opts });
const LONG = fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const MEDIUM = fmt({ weekday: "long", day: "numeric", month: "long" });
const SHORT = fmt({ day: "numeric", month: "short" });
const MONTH = fmt({ month: "long" });

const first = (s: string) => s.replace(/^1 /, "1er ");
export const formatLong = (iso: string) => first(LONG.format(toUTC(iso)));
export const formatMedium = (iso: string) => first(MEDIUM.format(toUTC(iso)).replace(/ 1 /, " 1er "));
export const formatShort = (iso: string) => SHORT.format(toUTC(iso)).replace(/^1 /, "1er ");
export const monthName = (month: number) => MONTH.format(Date.UTC(YEAR, month - 1, 1));
export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const inYear = (iso: string) => iso >= YEAR_START && iso <= YEAR_END;

/** Semaine 1 = 1er au 7 janvier 2027 … semaine 52 = 24 au 31 décembre. */
export const weekOf = (iso: string): number | null =>
  inYear(iso) ? Math.min(52, Math.floor(diffDays(iso, YEAR_START) / 7) + 1) : null;
export const weekStart = (week: number) => addDays(YEAR_START, (week - 1) * 7);
export const weekEnd = (week: number) => (week >= 52 ? YEAR_END : addDays(YEAR_START, week * 7 - 1));

export const monthOf = (iso: string): number | null => (inYear(iso) ? Number(iso.slice(5, 7)) : null);
export const monthStart = (month: number) => `${YEAR}-${String(month).padStart(2, "0")}-01`;
export const monthEnd = (month: number) => fromUTC(Date.UTC(YEAR, month, 0));
export const dayOfYear = (iso: string) => diffDays(iso, YEAR_START) + 1;

export const isLastDayOfMonth = (iso: string) => addDays(iso, 1).slice(8) === "01";

/** « il y a 3 jours », « hier », « aujourd'hui » — pour la dernière connexion. */
export function seenLabel(timestamp: string | null): string {
  if (!timestamp) return "jamais vu";
  const day = fromUTC(Date.parse(timestamp) + WAT_OFFSET_MS);
  const d = diffDays(todayWAT(), day);
  if (d <= 0) return "vu aujourd’hui";
  if (d === 1) return "vu hier";
  return `vu il y a ${d} jours`;
}

export const dateOfTimestamp = (timestamp: string) => fromUTC(Date.parse(timestamp) + WAT_OFFSET_MS);
