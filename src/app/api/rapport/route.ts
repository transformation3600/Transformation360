import { type NextRequest } from "next/server";
import { requireParticipant } from "@/lib/dal";
import { rateLimit } from "@/lib/security";
import { buildMonthlyReport, currentMonth, isReportMonth, renderReportPdf, reportFileName } from "@/lib/report";

/**
 * Rapport mensuel en PDF. Réservé au participant connecté : requireParticipant()
 * ici, et toutes les lectures passent par sa session (RLS), donc par ses lignes.
 */
export async function GET(request: NextRequest) {
  const { profile, userId } = await requireParticipant();
  // Fabriquer un PDF coûte du calcul : on plafonne les demandes par personne.
  if (!(await rateLimit("report-pdf", 20, 3600, userId))) {
    return new Response("Trop de rapports demandés. Réessaie dans une heure.", {
      status: 429,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "3600", "Cache-Control": "no-store" },
    });
  }
  const asked = request.nextUrl.searchParams.get("mois");
  const month = isReportMonth(asked) ? asked : currentMonth();
  const pdf = await renderReportPdf(await buildMonthlyReport(profile, month));

  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${reportFileName(month)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
