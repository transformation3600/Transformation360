import { type NextRequest } from "next/server";
import { getParticipants } from "@/lib/admin-data";
import { applyFilters, levelText, readFilters } from "@/lib/admin-filters";
import { requireAdmin } from "@/lib/dal";
import { dateOfTimestamp, todayWAT } from "@/lib/dates";

/**
 * Export tableur (CSV) du suivi. Réservé à l'équipe : requireAdmin() ici, et la
 * fonction SQL admin_participants() refuse de toute façon tout autre appelant.
 */

// Empêche l'« injection de formule » : une cellule qui commence par = + - @
// serait exécutée par Excel. On la neutralise avec une apostrophe.
const cell = (value: unknown) => {
  let s = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

export async function GET(request: NextRequest) {
  await requireAdmin();
  const filters = readFilters(Object.fromEntries(request.nextUrl.searchParams));
  const list = applyFilters(await getParticipants(), filters);

  const header = ["Prénom", "Nom", "Adresse mail", "WhatsApp", "Pays", "Ville", "Établissement", "Session", "Code", "Statut", "Niveau", "Fiches remplies (%)", "Régularité épargne (%)", "Épargne cumulée (F CFA)", "Score", "Inscrit le", "Dernière connexion"];
  const rows = list.map((p) => [
    p.first_name, p.last_name, p.email, p.whatsapp, p.country, p.city ?? "", p.institution ?? "", p.session_name ?? "", p.code ?? "",
    p.status === "active" ? "Actif" : p.status === "pending" ? "Non activé" : "Suspendu", levelText(p), p.sheets_pct, p.savings_pct, p.savings_total, p.score,
    dateOfTimestamp(p.created_at), p.last_seen_at ? dateOfTimestamp(p.last_seen_at) : "",
  ]);
  // BOM + point-virgule : s'ouvre directement dans Excel en français.
  const csv = "﻿" + [header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="transformation360-suivi-${todayWAT()}.csv"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
