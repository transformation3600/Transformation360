import { type NextRequest } from "next/server";
import { getAuditExport, readAuditFilters } from "@/lib/audit";
import { requireSuperAdmin } from "@/lib/dal";
import { todayWAT } from "@/lib/dates";

/** Export tableur (CSV) du journal, avec les mêmes filtres que la page. Réservé au super-administrateur. */

// Empêche l'« injection de formule » : une cellule qui commence par = + - @
// serait exécutée par Excel. On la neutralise avec une apostrophe.
const cell = (value: unknown) => {
  let s = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

const WHEN = new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Douala", dateStyle: "short", timeStyle: "medium" });

export async function GET(request: NextRequest) {
  await requireSuperAdmin();
  const filters = readAuditFilters(Object.fromEntries(request.nextUrl.searchParams));
  const entries = await getAuditExport(filters);

  const header = ["Date (heure de Douala)", "Catégorie", "Événement", "Résultat", "Auteur", "Compte concerné", "Détails", "Code technique"];
  const rows = entries.map((e) => [
    WHEN.format(new Date(e.created_at)), e.category, e.label, e.tone === "no" ? "Échec" : "Normal", e.actor ?? "", e.subject ?? "", e.details.join(" · "), e.action,
  ]);
  // BOM + point-virgule : s'ouvre directement dans Excel en français.
  const csv = "\uFEFF" + [header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="transformation360-journal-${todayWAT()}.csv"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
