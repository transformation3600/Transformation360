import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { periodStart } from "@/lib/challenge";
import { getChallenge, getMyStats, getTransactions, totals } from "@/lib/data";
import { addDays, capitalize, formatLong, inYear, todayWAT } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

// Rapport mensuel du participant : les chiffres du mois réunis sur une page,
// à télécharger ou à recevoir par mail. Tout est lu avec la session du
// participant : la RLS garantit qu'un rapport ne contient que ses données.

const MONTH = /^20\d{2}-(0[1-9]|1[0-2])$/;
const LABEL = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

export const currentMonth = () => todayWAT().slice(0, 7);
/** Un mois demandé est valide s'il est bien formé et déjà commencé. */
export const isReportMonth = (v: unknown): v is string => typeof v === "string" && MONTH.test(v) && v <= currentMonth();
export const monthLabel = (month: string) => capitalize(LABEL.format(Date.parse(`${month}-01T00:00:00Z`)));
export const reportFileName = (month: string) => `rapport-transformation360-${month}.pdf`;

export type MonthlyReport = {
  month: string;
  label: string;
  name: string;
  days: number;
  sheets: { filled: number; complete: number; objectives: number; average: number | null };
  money: { income: number; spent: number; balance: number; count: number; top: Array<{ label: string; amount: number }> };
  savings: { total: number; yes: number; free: number; no: number } | null;
  plan: { objectives: string[]; achievement: number | null; lessons: string } | null;
  score: number;
};

export async function buildMonthlyReport(profile: Profile, month: string): Promise<MonthlyReport> {
  const today = todayWAT();
  const from = `${month}-01`;
  const end = addDays(`${addDays(from, 32).slice(0, 7)}-01`, -1);
  const to = end > today ? today : end;
  const supabase = await createClient();

  const [sheetsRes, txs, challenge, stats, planRes] = await Promise.all([
    supabase.from("daily_sheets").select("sheet_date, is_complete, daily_objectives(achievement)").gte("sheet_date", from).lte("sheet_date", to),
    getTransactions(from, to),
    getChallenge(),
    getMyStats(),
    inYear(from) ? supabase.from("monthly_plans").select("objectives, review_achievement, review_lessons").eq("month", Number(month.slice(5))).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const sheets = (sheetsRes.data ?? []) as Array<{ is_complete: boolean; daily_objectives: Array<{ achievement: number | null }> }>;
  const rated = sheets.flatMap((s) => s.daily_objectives).filter((o) => o.achievement !== null);
  const t = totals(txs);
  const entries = challenge.entries.filter((e) => {
    const start = periodStart(e.frequency, e.period_index);
    return start >= from && start <= end;
  });
  const plan = planRes.data as { objectives: string[] | null; review_achievement: number | null; review_lessons: string | null } | null;

  return {
    month,
    label: monthLabel(month),
    name: `${profile.first_name} ${profile.last_name}`,
    days: Number(to.slice(8)),
    sheets: {
      filled: sheets.length,
      complete: sheets.filter((s) => s.is_complete).length,
      objectives: sheets.reduce((n, s) => n + s.daily_objectives.length, 0),
      average: rated.length ? Math.round(rated.reduce((n, o) => n + (o.achievement as number), 0) / rated.length) : null,
    },
    money: {
      income: t.income,
      spent: t.spent,
      balance: t.balance,
      count: txs.length,
      top: txs.filter((x) => x.kind === "out").sort((a, b) => b.amount - a.amount).slice(0, 5).map((x) => ({ label: x.label, amount: x.amount })),
    },
    savings: inYear(from)
      ? {
          total: entries.reduce((n, e) => n + e.amount, 0),
          yes: entries.filter((e) => e.answer === "yes").length,
          free: entries.filter((e) => e.answer === "free").length,
          no: entries.filter((e) => e.answer === "no").length,
        }
      : null,
    plan: plan ? { objectives: (plan.objectives ?? []).filter(Boolean), achievement: plan.review_achievement, lessons: plan.review_lessons ?? "" } : null,
    score: stats.score,
  };
}

// --- Mise en page PDF --------------------------------------------------------
const NAVY = rgb(10 / 255, 47 / 255, 110 / 255);
const BRAND = rgb(0, 74 / 255, 173 / 255);
const ACCENT = rgb(1, 145 / 255, 77 / 255);
const INK = rgb(11 / 255, 27 / 255, 63 / 255);
const MUTED = rgb(94 / 255, 106 / 255, 133 / 255);
const LINE = rgb(230 / 255, 227 / 255, 218 / 255);
const PAPER = rgb(245 / 255, 244 / 255, 239 / 255);
const OK = rgb(11 / 255, 138 / 255, 95 / 255);
const NO = rgb(201 / 255, 58 / 255, 58 / 255);
const WHITE = rgb(1, 1, 1);

// Les polices standard d'un PDF ne connaissent que l'alphabet latin : on
// remplace les espaces insécables et on retire ce qui ne peut pas s'écrire.
const clean = (s: string) =>
  s
    .replace(/[   ]/g, " ")
    .replace(/[^ -~¡-ÿ‘’“”–—…Œœ€]/g, "")
    .trim();
const money = (n: number) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(n).replace(/[   ]/g, " ")} F CFA`;

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of clean(text).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(next, size) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

export async function renderReportPdf(r: MonthlyReport): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Rapport mensuel ${r.label} - TRANSFORMATION 360`);
  pdf.setAuthor("TRANSFORMATION 360");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const italic = await pdf.embedFont(StandardFonts.TimesRomanItalic);

  const W = 595.28, H = 841.89, M = 44;
  let page: PDFPage = pdf.addPage([W, H]);
  let y = H;

  const text = (s: string, x: number, yy: number, size: number, font = regular, color = INK) => page.drawText(clean(s), { x, y: yy, size, font, color });
  const right = (s: string, xRight: number, yy: number, size: number, font = regular, color = INK) => text(s, xRight - font.widthOfTextAtSize(clean(s), size), yy, size, font, color);
  const need = (h: number) => {
    if (y - h < 70) {
      page = pdf.addPage([W, H]);
      y = H - M;
    }
  };

  // Bandeau
  page.drawRectangle({ x: 0, y: H - 150, width: W, height: 150, color: NAVY });
  text("TRANSFORMATION", M, H - 50, 12, bold, WHITE);
  text("360", M + bold.widthOfTextAtSize("TRANSFORMATION ", 12), H - 50, 12, bold, ACCENT);
  right("Planifier - Optimiser - Réussir", W - M, H - 50, 9, regular, rgb(0.78, 0.83, 0.93));
  text("Rapport mensuel", M, H - 96, 28, bold, WHITE);
  text(r.label, M, H - 124, 20, italic, ACCENT);
  right(r.name, W - M, H - 96, 12, bold, WHITE);
  right(`${r.days} jour${r.days > 1 ? "s" : ""} suivi${r.days > 1 ? "s" : ""}`, W - M, H - 114, 9.5, regular, rgb(0.78, 0.83, 0.93));
  y = H - 150 - 30;

  // Quatre chiffres clés
  const tiles: Array<[string, string]> = [
    ["Fiches remplies", `${r.sheets.filled} / ${r.days}`],
    ["Niveau moyen", r.sheets.average === null ? "-" : `${r.sheets.average} %`],
    ["Solde du mois", money(r.money.balance)],
    ["Score de régularité", String(r.score)],
  ];
  const gap = 10, tw = (W - 2 * M - gap * 3) / 4;
  tiles.forEach(([label, value], i) => {
    const x = M + i * (tw + gap);
    page.drawRectangle({ x, y: y - 62, width: tw, height: 62, color: PAPER });
    text(label, x + 12, y - 22, 8.5, regular, MUTED);
    let size = 15;
    while (size > 9 && bold.widthOfTextAtSize(clean(value), size) > tw - 24) size -= 0.5;
    text(value, x + 12, y - 46, size, bold, NAVY);
  });
  y -= 62 + 30;

  const section = (title: string) => {
    need(60);
    page.drawRectangle({ x: M, y: y - 3, width: 18, height: 3, color: ACCENT });
    text(title, M, y - 22, 14, bold, NAVY);
    y -= 38;
  };
  const row = (label: string, value: string, color = INK) => {
    need(24);
    text(label, M, y - 4, 10.5, regular, MUTED);
    right(value, W - M, y - 4, 10.5, bold, color);
    page.drawLine({ start: { x: M, y: y - 12 }, end: { x: W - M, y: y - 12 }, thickness: 0.6, color: LINE });
    y -= 24;
  };
  const paragraph = (s: string, font = regular, color = INK) => {
    for (const line of wrap(s, font, 10.5, W - 2 * M)) {
      need(16);
      text(line, M, y - 4, 10.5, font, color);
      y -= 16;
    }
  };

  section("Mes fiches du jour");
  row("Jours avec une fiche remplie", `${r.sheets.filled} sur ${r.days}`);
  row("Fiches complètes (objectifs notés le soir)", String(r.sheets.complete));
  row("Objectifs écrits dans le mois", String(r.sheets.objectives));
  row("Niveau moyen d'atteinte", r.sheets.average === null ? "Pas encore noté" : `${r.sheets.average} %`, BRAND);
  y -= 14;

  section("Mon reporting financier");
  row("Total reçu", money(r.money.income), OK);
  row("Total dépensé", money(r.money.spent), NO);
  row("Solde du mois", money(r.money.balance));
  row("Mouvements notés", String(r.money.count));
  if (r.money.top.length) {
    y -= 8;
    need(20);
    text("Mes plus grosses dépenses", M, y - 4, 9, bold, MUTED);
    y -= 20;
    for (const t of r.money.top) row(wrap(t.label, regular, 10.5, 330)[0] ?? "-", money(t.amount));
  }
  y -= 14;

  section("Mon Challenge Épargne");
  if (!r.savings) paragraph("Le Challenge Épargne commence le 1er janvier 2027.", regular, MUTED);
  else {
    row("Épargne réelle du mois", money(r.savings.total), BRAND);
    row("Échéances tenues (OUI)", String(r.savings.yes), OK);
    row("Échéances en montant libre", String(r.savings.free));
    row("Échéances manquées (NON)", String(r.savings.no), NO);
  }
  y -= 14;

  if (r.plan && (r.plan.objectives.length || r.plan.achievement !== null || r.plan.lessons)) {
    section("Ma planification du mois");
    r.plan.objectives.forEach((o, i) => paragraph(`${i + 1}. ${o}`));
    if (r.plan.achievement !== null) {
      y -= 6;
      row("Niveau d'atteinte de mes objectifs du mois", `${r.plan.achievement} %`, BRAND);
    }
    if (r.plan.lessons) {
      y -= 6;
      need(20);
      text("Leçons principales", M, y - 4, 9, bold, MUTED);
      y -= 18;
      paragraph(r.plan.lessons);
    }
  }

  // Pied de page sur chaque page
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    page = p;
    p.drawLine({ start: { x: M, y: 52 }, end: { x: W - M, y: 52 }, thickness: 0.6, color: LINE });
    text(`Document personnel, généré le ${formatLong(todayWAT())}. La plateforme ne garde jamais ton argent.`, M, 36, 8, regular, MUTED);
    right(`${i + 1} / ${pages.length}`, W - M, 36, 8, regular, MUTED);
  });

  return pdf.save();
}
