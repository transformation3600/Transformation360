import type { Metadata } from "next";
import { ShareMessage } from "@/components/admin/actions";
import { AdminTitle } from "@/components/admin/title";
import { Card, CardTitle, Empty } from "@/components/ui";
import { requireAdmin } from "@/lib/dal";
import { getLeaderboard } from "@/lib/data";
import { formatMedium, todayWAT, weekOf } from "@/lib/dates";
import { cx } from "@/lib/format";

export const metadata: Metadata = { title: "Classement" };

const MEDAL = ["🥇", "🥈", "🥉"];

export default async function AdminLeaderboard() {
  await requireAdmin();
  const board = await getLeaderboard();
  const today = todayWAT();
  const week = weekOf(today);

  const message = [
    `🏆 *CLASSEMENT TRANSFORMATION 360*`,
    week ? `Semaine ${week} — au ${formatMedium(today)}` : `Au ${formatMedium(today)}`,
    ``,
    ...board.slice(0, 10).map((r) => `${MEDAL[r.rank - 1] ?? `${r.rank}.`} ${r.display_name} — ${r.score} pts (fiches ${r.sheets_pct} %, épargne ${r.savings_pct} %)`),
    ``,
    `Le score récompense la régularité : les fiches remplies et les échéances d’épargne tenues.`,
    `Bravo à tous. On continue : *Planifier - Optimiser - Réussir* 💪`,
  ].join("\n");

  return (
    <>
      <AdminTitle title="Classement" accent="du challenge.">Le classement complet, avec les noms. Les participants qui l’ont demandé apparaissent en initiales côté public.</AdminTitle>
      <div className="grid gap-4 stagger lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-start">
        <Card>
          <CardTitle>Classement général</CardTitle>
          {board.length === 0 ? (
            <Empty title="Pas encore de classement." />
          ) : (
            <ol className="space-y-1">
              {board.map((r, i) => (
                <li key={i} className="flex items-center gap-3 rounded-2xl px-2 py-2.5">
                  <span className={cx("grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold tnum", r.rank <= 3 ? "bg-accent text-accent-ink" : "bg-paper text-muted")}>{r.rank}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{r.display_name}</p>
                    <p className="text-xs text-muted tnum">Fiches {r.sheets_pct} % · Épargne {r.savings_pct} %</p>
                  </div>
                  <p className="text-lg font-bold tracking-tight tnum">{r.score}</p>
                </li>
              ))}
            </ol>
          )}
        </Card>
        <Card tone="accent">
          <h2 className="text-[17px] font-semibold tracking-tight">Message pour le groupe WhatsApp</h2>
          <p className="mb-4 mt-1 text-sm text-accent-ink/80">Les dix premiers, prêts à être collés dans le groupe des participants.</p>
          <ShareMessage text={message} />
        </Card>
      </div>
    </>
  );
}
