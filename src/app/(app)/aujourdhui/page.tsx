import { ArrowDownLeft, ArrowRight, ArrowUpRight, CalendarClock, Check, CircleDashed, Flame, GraduationCap, NotebookPen, PiggyBank, Plus, ReceiptText, Target, Trophy, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Page, Section, StepPill, Tile, Tiles } from "@/components/app/shell";
import { LinkButton, Notice, Ring } from "@/components/ui";
import { currentLevel, expectedAmount, isFlexibleLevel, periodOf, toSegments, UNIT } from "@/lib/challenge";
import { isPending, requireMember } from "@/lib/dal";
import { dayAverage, getChallenge, getMyStats, getSheet, getSheetDates, getStreak, getTrainings, getTransactions, totals } from "@/lib/data";
import { YEAR_START, addDays, capitalize, formatLong, isIsoDate, todayWAT, weekdayOf } from "@/lib/dates";
import { cx, fcfa } from "@/lib/format";

export const metadata: Metadata = { title: "Aujourd’hui" };

const ANSWER = { yes: ["OUI", "ok", Check], free: ["Libre", "accent", Check], no: ["NON", "no", X] } as const;

export default async function TodayPage({ searchParams }: PageProps<"/aujourdhui">) {
  const [{ profile }, params] = await Promise.all([requireMember(), searchParams]);
  const today = todayWAT();
  const asked = isIsoDate(params.date) && params.date <= today ? params.date : today;
  const isToday = asked === today;

  // La semaine affichée, du lundi au dimanche.
  const monday = addDays(asked, -((weekdayOf(asked) + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));

  const [sheet, txs, challenge, stats, streak, filled, trainings] = await Promise.all([
    getSheet(asked), getTransactions(asked, asked), getChallenge(), getMyStats(), getStreak(today), getSheetDates(monday, week[6]), getTrainings(),
  ]);

  const objectives = sheet?.objectives ?? [];
  const average = dayAverage(objectives);
  const money = totals(txs);

  // Échéance d'épargne en cours pour la date affichée.
  const level = currentLevel(toSegments(challenge.enrollments));
  const flexible = level ? isFlexibleLevel(level.frequency, level.base_amount) : false;
  const index = level ? periodOf(level.frequency, asked) : null;
  const entry = level && index ? challenge.entries.find((e) => e.frequency === level.frequency && e.period_index === index) : undefined;
  const period = level ? { daily: "aujourd’hui", weekly: "cette semaine", monthly: "ce mois-ci" }[level.frequency] : "";

  const [weekday, dayNumber, monthWord, year] = formatLong(asked).split(" ");
  const fiche = `/fiche/${asked}`;

  return (
    <Page className="space-y-9">
      <div className="animate-rise space-y-6">
        <header className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="eyebrow">{weekday} {dayNumber} {monthWord} {year}</p>
            <h1 className="mt-2 font-serif text-[40px] leading-[1.02] tracking-[-0.01em] text-navy sm:text-[48px]">
              {isToday ? "Bonjour," : "Journée de"} <em className="text-accent">{profile.first_name}.</em>
            </h1>
          </div>
          <StepPill prev={`/aujourdhui?date=${addDays(asked, -7)}`} next={isToday ? undefined : `/aujourdhui?date=${addDays(asked, 7) > today ? today : addDays(asked, 7)}`} />
        </header>

        {/* La semaine : un point sous chaque jour où la fiche est remplie. */}
        <nav aria-label="Jours de la semaine">
          <ul className="grid grid-cols-7 gap-1">
            {week.map((d, i) => {
              const selected = d === asked;
              const body = (
                <>
                  <span className={cx("text-[10.5px] font-semibold uppercase tracking-wider", selected ? "text-white/70" : "text-faint")}>{"LMMJVSD"[i]}</span>
                  <span className="mt-1 text-[15px] font-semibold tnum">{Number(d.slice(8))}</span>
                  <span className={cx("mt-1.5 size-1.5 rounded-full", filled.has(d) ? "bg-accent" : selected ? "bg-white/25" : "bg-line")} />
                </>
              );
              const look = "flex flex-col items-center rounded-[18px] py-2.5 transition-[background-color,transform] duration-200";
              return (
                <li key={d}>
                  {d > today ? (
                    <span className={cx(look, "text-faint/60")}>{body}</span>
                  ) : (
                    <Link
                      href={`/aujourdhui?date=${d}`}
                      scroll={false}
                      aria-current={selected ? "date" : undefined}
                      aria-label={capitalize(formatLong(d)) + (filled.has(d) ? ", fiche remplie" : "")}
                      className={cx(look, "active:scale-95", selected ? "bg-navy text-white shadow-[0_10px_20px_-12px_rgb(10_47_110/0.8)]" : "text-navy hover:bg-surface")}
                    >
                      {body}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      {isPending(profile) ? (
        params.bienvenue && (
          <Notice>
            Bienvenue, {profile.first_name} ! Fais le tour de la plateforme. Pour l’utiliser, active ton compte avec le code remis pendant la formation.
          </Notice>
        )
      ) : (
        (params.bienvenue || params.active) && (
          <Notice tone="ok">
            Bienvenue, {profile.first_name} ! Ton compte est actif. Commence par écrire tes objectifs du jour, puis choisis ton niveau de challenge.
          </Notice>
        )
      )}

      {/* La journée en un coup d'œil */}
      <section className="relative animate-rise overflow-hidden rounded-[28px] bg-navy p-5 text-white shadow-[0_24px_48px_-28px_rgb(10_47_110/0.7)] sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-azure/45 blur-[70px]" />
        <div className="relative flex items-center justify-between gap-5">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">{isToday ? "Ta journée" : "Cette journée"}</p>
            <p className="mt-2 font-serif text-[30px] leading-[1.05] sm:text-[34px]">
              {objectives.length === 0 ? "Rien n’est encore écrit." : average === null ? "Objectifs posés." : average >= 80 ? "Belle journée." : "Journée notée."}
            </p>
            <p className="mt-2 max-w-[17rem] text-sm leading-relaxed text-white/70">
              {objectives.length === 0
                ? isToday ? "Cinq minutes ce matin : écris tes objectifs et ton plan d’action." : "Aucune fiche n’a été remplie ce jour-là."
                : average === null
                  ? "Tes objectifs sont posés. Ce soir, coche tes actions et note ton niveau."
                  : `Niveau moyen de la journée : ${average} %.`}
            </p>
          </div>
          <Ring value={average ?? 0} size={96} stroke={8}>
            <div>
              <p className="text-[26px] font-bold leading-none tracking-tight tnum">{average ?? "–"}</p>
              <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.16em] text-white/50">{average === null ? "à noter" : "%"}</p>
            </div>
          </Ring>
        </div>
        <LinkButton href={fiche} variant="accent" size="lg" block className="relative mt-5 rounded-full">
          {objectives.length === 0 ? "Écrire mes objectifs" : "Ouvrir ma fiche du jour"} <ArrowRight className="size-4" aria-hidden="true" />
        </LinkButton>
      </section>

      {objectives.length > 0 && (
        <Section title="Mes objectifs" href={fiche} total={average === null ? `${objectives.length} sur 5` : `${average} %`} className="animate-rise">
          <ol className="divide-y divide-line/70 overflow-hidden rounded-[22px] bg-surface ring-1 ring-inset ring-line/80">
            {objectives.map((o, i) => {
              const done = o.actions.filter((a) => a.done).length;
              const progress = o.achievement ?? (o.actions.length ? (done / o.actions.length) * 100 : 0);
              return (
                <li key={i}>
                  <Link href={fiche} className="flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-paper/60">
                    <Ring value={progress} size={40} stroke={3.5} tone="brand">
                      <span className="text-[13px] font-bold text-navy tnum">{i + 1}</span>
                    </Ring>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[15px] font-medium leading-snug">{o.title}</span>
                      {o.actions.length > 0 && (
                        <span className="mt-0.5 block text-[12px] text-muted tnum">
                          {done} action{done > 1 ? "s" : ""} sur {o.actions.length}
                        </span>
                      )}
                    </span>
                    <span className={o.achievement !== null ? "shrink-0 text-[15px] font-semibold tnum" : "shrink-0 text-[13px] text-faint"}>
                      {o.achievement !== null ? `${o.achievement} %` : "à noter"}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </Section>
      )}

      <Section title="Argent du jour" href={`/reporting?date=${asked}`} total={fcfa(money.balance)} className="animate-rise">
        <Tiles>
          <Tile icon={ArrowDownLeft} tone="ok" label="Entrées" value={fcfa(money.income)} href={`/reporting?date=${asked}`} />
          <Tile icon={ArrowUpRight} tone="no" label="Sorties" value={fcfa(money.spent)} href={`/reporting?date=${asked}`} />
          <Tile icon={ReceiptText} label="Notés" value={txs.length} href={`/reporting?date=${asked}`} />
          <Tile icon={Plus} tone="ghost" label="Ajouter" href={`/reporting?date=${asked}`} />
        </Tiles>
      </Section>

      <Section title="Challenge Épargne" href={level ? "/epargne" : "/epargne/niveau"} total={fcfa(stats.savings_total)} className="animate-rise">
        {!level ? (
          <div className="flex items-center gap-4 rounded-[22px] bg-surface p-4 ring-1 ring-inset ring-line/80">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-accent-ink">
              <PiggyBank className="size-6" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <p className="min-w-0 flex-1 text-sm leading-snug text-muted">
              <strong className="block text-[15px] font-semibold text-ink">Treize niveaux</strong>
              Douze montants fixes, ou le niveau Libre sans montant imposé.
            </p>
            <LinkButton href="/epargne/niveau" variant="accent" size="sm" className="rounded-full">Choisir</LinkButton>
          </div>
        ) : (
          <Tiles>
            <Tile icon={PiggyBank} tone="accent" label="Mon niveau" value={flexible ? "Libre · quotidien" : `${fcfa(level.base_amount)} / ${UNIT[level.frequency]}`} href="/epargne/niveau" />
            <Tile
              icon={CalendarClock}
              label={index ? capitalize(period) : "Début"}
              value={index
                ? entry
                  ? entry.answer === "no" ? "0 F" : fcfa(entry.amount)
                  : flexible ? "À noter" : fcfa(expectedAmount(level.base_amount, index))
                : "1er janv."}
              href="/epargne"
            />
            {entry ? (
              <Tile icon={ANSWER[entry.answer][2]} tone={ANSWER[entry.answer][1]} label="Marqué" value={ANSWER[entry.answer][0]} href="/epargne" />
            ) : (
              <Tile icon={index ? Plus : CircleDashed} tone="ghost" label={index ? "Marquer" : "En attente"} href="/epargne" />
            )}
            <Tile icon={Target} label="Régularité" value={`${stats.savings_pct} %`} progress={stats.savings_pct} href="/epargne" />
          </Tiles>
        )}
      </Section>

      <Section title="Ma régularité" href="/plus" total={`score ${stats.score}`} className="animate-rise">
        <Tiles>
          <Tile icon={Flame} tone="accent" label="Série" value={`${streak} jour${streak > 1 ? "s" : ""}`} />
          <Tile icon={NotebookPen} label="Fiches" value={`${stats.sheets_pct} %`} progress={stats.sheets_pct} href={fiche} />
          <Tile icon={PiggyBank} label="Épargne" value={`${stats.savings_pct} %`} progress={stats.savings_pct} href="/epargne" />
          <Tile icon={Trophy} tone="brand" label="Rang" href="/plus" />
        </Tiles>
      </Section>

      {trainings.length > 0 && (
        <Section title="Formations" href="/formations" total={`${trainings.length} formation${trainings.length > 1 ? "s" : ""}`} className="animate-rise">
          <Link href={`/formations/${trainings[0].id}`} className="flex items-center gap-4 rounded-[22px] bg-surface p-4 ring-1 ring-inset ring-line/80 transition-colors hover:bg-paper/60">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand text-white">
              <GraduationCap className="size-6" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="eyebrow block">Dernière formation</span>
              <span className="mt-0.5 line-clamp-2 block text-[15px] font-semibold leading-snug text-navy">{trainings[0].title}</span>
            </span>
            <ArrowRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
          </Link>
        </Section>
      )}

      {level && today < YEAR_START && (
        <p className="px-1 text-center text-xs text-faint">Échéance par {UNIT[level.frequency]} à partir du 1er janvier 2027.</p>
      )}
    </Page>
  );
}
