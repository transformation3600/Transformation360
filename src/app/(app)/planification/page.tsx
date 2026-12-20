import type { Metadata } from "next";
import { MonthPlanForm, ReviewForm, WeekPlanForm } from "@/components/app/planning-forms";
import { Page, PageHeader, Stepper } from "@/components/app/shell";
import { LinkButton, Notice, Segmented } from "@/components/ui";
import { isPending, requireMember } from "@/lib/dal";
import { capitalize, formatShort, isLastDayOfMonth, monthName, monthOf, todayWAT, weekEnd, weekOf, weekStart } from "@/lib/dates";
import { DEMO_MONTH_PLAN, DEMO_WEEK_PLAN } from "@/lib/demo";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Planification" };

const clamp = (raw: unknown, min: number, max: number, fallback: number) => {
  const n = Number(raw);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
};

export default async function PlanningPage({ searchParams }: PageProps<"/planification">) {
  const [{ profile }, params] = await Promise.all([requireMember(), searchParams]);
  const today = todayWAT();
  const view = params.vue === "mois" ? "mois" : "semaine";
  const mode = params.mode === "bilan" ? "bilan" : "plan";
  const max = view === "semaine" ? 52 : 12;
  const n = clamp(params.n, 1, max, (view === "semaine" ? weekOf(today) : monthOf(today)) ?? 1);
  const href = (o: { vue?: string; mode?: string; n?: number }) => `/planification?vue=${o.vue ?? view}&mode=${o.mode ?? mode}${o.n ? `&n=${o.n}` : o.vue ? "" : `&n=${n}`}`;

  const supabase = await createClient();
  const table = view === "semaine" ? "weekly_plans" : "monthly_plans";
  const { data: saved } = await supabase.from(table).select("*").eq(view === "semaine" ? "week" : "month", n).maybeSingle();
  // Compte non activé : une planification d'exemple, pour montrer à quoi sert la page.
  const row = isPending(profile) ? ((view === "semaine" ? DEMO_WEEK_PLAN : DEMO_MONTH_PLAN) as unknown as typeof saved) : saved;
  const review = {
    review_feeling: row?.review_feeling ?? "", review_learned: row?.review_learned ?? "",
    review_achievement: row?.review_achievement ?? null, review_lessons: row?.review_lessons ?? "",
  };
  const nextMonth = monthOf(today) ? Math.min(12, (monthOf(today) as number) + 1) : 1;

  return (
    <Page>
      <PageHeader eyebrow="Ta cascade : mois, semaine, jour" title="Planification" accent="et bilans." />
      <div className="space-y-4 stagger">
        <Segmented
          current={view}
          items={[
            { key: "jour", label: "Jour", href: `/fiche/${today}` },
            { key: "semaine", label: "Semaine", href: href({ vue: "semaine" }) },
            { key: "mois", label: "Mois", href: href({ vue: "mois" }) },
          ]}
        />

        <Stepper
          prev={n > 1 ? href({ n: n - 1 }) : undefined}
          next={n < max ? href({ n: n + 1 }) : undefined}
          label={
            view === "semaine" ? (
              <>
                <p className="text-lg font-semibold tracking-tight text-navy">Semaine {n}</p>
                <p className="text-[13px] text-muted">du {formatShort(weekStart(n))} au {formatShort(weekEnd(n))} 2027</p>
              </>
            ) : (
              <>
                <p className="text-lg font-semibold tracking-tight text-navy">{capitalize(monthName(n))}</p>
                <p className="text-[13px] text-muted">2027</p>
              </>
            )
          }
        />

        <Segmented
          current={mode}
          items={[
            { key: "plan", label: "Planification", href: href({ mode: "plan" }) },
            { key: "bilan", label: "Bilan", href: href({ mode: "bilan" }) },
          ]}
        />

        {isLastDayOfMonth(today) && view === "mois" && n !== nextMonth && (
          <Notice tone="accent">
            C’est le dernier jour du mois : fais ton bilan, puis prépare {monthName(nextMonth)}.
            <LinkButton href={href({ mode: "plan", n: nextMonth })} variant="accent" size="sm" className="mt-3 flex w-fit">
              Planifier {monthName(nextMonth)}
            </LinkButton>
          </Notice>
        )}

        {mode === "bilan" ? (
          <ReviewForm key={`${view}-${n}-b`} scope={view === "semaine" ? "week" : "month"} n={n} initial={review} />
        ) : view === "semaine" ? (
          <WeekPlanForm
            key={`w-${n}`}
            week={n}
            initial={{ objectives: row?.objectives ?? [], resolutions: row?.resolutions ?? [], book_title: row?.book_title ?? "", book_author: row?.book_author ?? "", book_reason: row?.book_reason ?? "" }}
          />
        ) : (
          <MonthPlanForm key={`m-${n}`} month={n} initial={{ objectives: row?.objectives ?? [], books: row?.books ?? [], trainings: row?.trainings ?? [] }} />
        )}
      </div>
    </Page>
  );
}
