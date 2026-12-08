import { type NextRequest } from "next/server";
import { requireParticipant } from "@/lib/dal";
import { buildMonthlyReport, currentMonth, isReportMonth, renderReportPdf, reportFileName } from "@/lib/report";

/**
 * Rapport mensuel en PDF. Réservé au participant connecté : requireParticipant()
 * ici, et toutes les lectures passent par sa session (RLS), donc par ses lignes.
 */
export async function GET(request: NextRequest) {
  const { profile } = await requireParticipant();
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
