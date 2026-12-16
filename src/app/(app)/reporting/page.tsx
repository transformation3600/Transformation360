import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import { ReportActions } from "@/components/app/report-actions";
import { FinanceNav, Page, PageHeader, Section, StepPill } from "@/components/app/shell";
import { TxForm, TxList } from "@/components/app/tx";
import { Card, CardTitle } from "@/components/ui";
import { requireParticipant } from "@/lib/dal";
import { getTransactions, totals } from "@/lib/data";
import { addDays, capitalize, formatLong, formatShort, isIsoDate, todayWAT, weekEnd, weekOf, weekStart } from "@/lib/dates";
import { fcfa } from "@/lib/format";

export const metadata: Metadata = { title: "Reporting financier" };

const MONTH = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

function Summary({ title, range, t }: { title: string; range: string; t: ReturnType<typeof totals> }) {
  const row = "flex items-baseline justify-between gap-4 px-4 py-3.5";
  return (
    <Section title={title} total={range}>
      <dl className="divide-y divide-line/70 overflow-hidden rounded-[22px] bg-surface ring-1 ring-inset ring-line/80">
        <div className={row}>
          <dt className="text-[15px] text-muted">Total reçu</dt>
          <dd className="text-[15px] font-semibold text-ok tnum">{fcfa(t.income)}</dd>
        </div>
        <div className={row}>
          <dt className="text-[15px] text-muted">Total dépensé</dt>
          <dd className="text-[15px] font-semibold text-no tnum">{fcfa(t.spent)}</dd>
        </div>
        <div className={row}>
          <dt className="text-[15px] text-muted">Solde</dt>
          <dd className="text-[15px] font-semibold tnum">{fcfa(t.balance)}</dd>
        </div>
        <div className={row}>
          <dt className="shrink-0 text-[15px] text-muted">Plus grosse dépense</dt>
          <dd className="min-w-0 text-right text-[15px] font-semibold tnum">
            {t.biggest ? fcfa(t.biggest.amount) : "—"}
            {t.biggest && <span className="block truncate text-xs font-normal text-muted">{t.biggest.label}</span>}
          </dd>
        </div>
      </dl>
    </Section>
  );
}

export default async function ReportingPage({ searchParams }: PageProps<"/reporting">) {
  const [{ userId, profile }, params] = await Promise.all([requireParticipant(), searchParams]);
  const today = todayWAT();
  const date = isIsoDate(params.date) && params.date <= today ? params.date : today;

  // Semaine du programme en 2027 ; sept jours glissants avant le lancement.
  const week = weekOf(date);
  const wFrom = week ? weekStart(week) : addDays(date, -6);
  const wTo = week ? weekEnd(week) : date;
  const mFrom = `${date.slice(0, 7)}-01`;
  const mTo = addDays(`${addDays(mFrom, 32).slice(0, 7)}-01`, -1);

  const all = await getTransactions(mFrom < wFrom ? mFrom : wFrom, mTo > wTo ? mTo : wTo);
  const day = all.filter((t) => t.tx_date === date);
  const d = totals(day);

  return (
    <Page>
      <PageHeader
        eyebrow={date === today ? "Aujourd’hui" : capitalize(formatLong(date))}
        title="Reporting"
        accent="financier."
        action={<StepPill prev={`/reporting?date=${addDays(date, -1)}`} next={date < today ? `/reporting?date=${addDays(date, 1)}` : undefined} />}
      />
      <FinanceNav active="reporting" />
      <div className="space-y-8 stagger">
        <section className="relative overflow-hidden rounded-[28px] bg-navy p-5 text-white shadow-[0_24px_48px_-28px_rgb(10_47_110/0.7)] sm:p-6">
          <div className="pointer-events-none absolute -right-16 -top-24 size-56 rounded-full bg-azure/45 blur-[70px]" />
          <p className="relative text-[13px] font-medium text-white/70">Solde du jour</p>
          <p className="relative mt-1 text-[44px] font-bold leading-none tracking-[-0.03em] tnum">{fcfa(d.balance)}</p>
          <div className="relative mt-5 grid grid-cols-2 gap-2.5">
            <div className="flex items-center gap-3 rounded-2xl bg-white/[0.09] p-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 text-[#6fe3b6]"><ArrowDownLeft className="size-[18px]" aria-hidden="true" /></span>
              <div className="min-w-0">
                <p className="text-[12px] text-white/65">Entrées</p>
                <p className="truncate text-[15px] font-semibold tnum">{fcfa(d.income)}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-2xl bg-white/[0.09] p-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 text-[#ffa29c]"><ArrowUpRight className="size-[18px]" aria-hidden="true" /></span>
              <div className="min-w-0">
                <p className="text-[12px] text-white/65">Sorties</p>
                <p className="truncate text-[15px] font-semibold tnum">{fcfa(d.spent)}</p>
              </div>
            </div>
          </div>
        </section>

        <Card>
          <CardTitle>Nouveau mouvement</CardTitle>
          <TxForm key={date} userId={userId} date={date} />
        </Card>

        <TxList userId={userId} date={date} items={day} />

        <Summary
          title={week ? `Bilan de la semaine ${week}` : "Bilan des 7 derniers jours"}
          range={`${formatShort(wFrom)} – ${formatShort(wTo)}`}
          t={totals(all.filter((t) => t.tx_date >= wFrom && t.tx_date <= wTo))}
        />
        <Summary title="Bilan du mois" range={capitalize(MONTH.format(Date.parse(`${mFrom}T00:00:00Z`)))} t={totals(all.filter((t) => t.tx_date >= mFrom && t.tx_date <= mTo))} />

        <ReportActions month={date.slice(0, 7)} label={capitalize(MONTH.format(Date.parse(`${mFrom}T00:00:00Z`)))} email={profile.email} />

        <p className="px-2 text-center text-xs leading-relaxed text-faint">Le détail de ton reporting est privé : toi seul peux le lire.</p>
      </div>
    </Page>
  );
}
