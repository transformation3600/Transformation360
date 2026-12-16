import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SavingsMarker } from "@/components/app/savings";
import { FinanceNav, Page, PageHeader, Stepper } from "@/components/app/shell";
import { Badge, Card, CardTitle, Notice, Progress } from "@/components/ui";
import { annualTotal, currentLevel, editableUntil, expectedAmount, isFlexibleLevel, levelFor, levelLabel, periodCount, periodEnd, periodOf, periodStart, toSegments } from "@/lib/challenge";
import { requireParticipant } from "@/lib/dal";
import { getChallenge, getMyStats } from "@/lib/data";
import { YEAR_START, capitalize, dayOfYear, formatMedium, formatShort, monthEnd, monthName, monthStart, todayWAT, weekdayOf } from "@/lib/dates";
import { cx, fcfa, num } from "@/lib/format";
import type { SavingsEntry } from "@/lib/types";

export const metadata: Metadata = { title: "Challenge Épargne 2027" };

const TONE = { yes: "bg-ok text-white", free: "bg-accent text-accent-ink", no: "bg-no text-white" } as const;
const WORD = { yes: ["OUI", "ok"], free: ["Libre", "accent"], no: ["NON", "no"] } as const;
const int = (raw: unknown) => (typeof raw === "string" && /^\d{1,3}$/.test(raw) ? Number(raw) : null);

export default async function SavingsPage({ searchParams }: PageProps<"/epargne">) {
  const [, params] = await Promise.all([requireParticipant(), searchParams]);
  const [{ enrollments, entries }, stats] = await Promise.all([getChallenge(), getMyStats()]);
  if (enrollments.length === 0) redirect("/epargne/niveau");

  const today = todayWAT();
  const segments = toSegments(enrollments);
  const level = currentLevel(segments)!;
  const f = level.frequency;
  const flexible = isFlexibleLevel(f, level.base_amount);
  const count = periodCount(f);
  const started = today >= YEAR_START;
  const current = periodOf(f, today);
  const byIndex = new Map<number, SavingsEntry>(entries.filter((e) => e.frequency === f).map((e) => [e.period_index, e]));

  const canMark = (i: number) => i >= 1 && i <= count && periodStart(f, i) <= today && today <= editableUntil(f, i) && levelFor(segments, f, i) !== null;
  const asked = int(params.e);
  const selected = asked && canMark(asked) ? asked : current && canMark(current) ? current : null;
  const selectedLevel = selected ? levelFor(segments, f, selected) : null;
  const selectedFlexible = selectedLevel ? isFlexibleLevel(f, selectedLevel.base_amount) : flexible;
  const previous = current && current > 1 && canMark(current - 1) && !byIndex.has(current - 1) ? current - 1 : null;

  const label = (i: number) =>
    f === "daily" ? capitalize(formatMedium(periodStart(f, i))) : f === "weekly" ? `Semaine ${i} · ${formatShort(periodStart(f, i))} – ${formatShort(periodEnd(f, i))}` : capitalize(monthName(i));

  const target = flexible ? null : annualTotal(f, level.base_amount);
  const month = Math.min(12, Math.max(1, int(params.m) ?? Number((selected && f === "daily" ? periodStart(f, selected) : started ? today : YEAR_START).slice(5, 7))));
  const link = (o: { e?: number; m?: number }) => `/epargne?${new URLSearchParams(Object.entries({ m: String(o.m ?? month), ...(o.e ? { e: String(o.e) } : {}) })).toString()}`;

  return (
    <Page>
      <PageHeader
        eyebrow={`Niveau ${levelLabel(f, level.base_amount)}`}
        title="Challenge Épargne"
        accent="2027."
        action={<Link href="/epargne/niveau" className="mt-1 shrink-0 rounded-full border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-navy hover:border-brand/40">Changer</Link>}
      />
      <FinanceNav active="savings" />

      <div className="space-y-4 stagger">
        {!started ? (
          <Card tone="night">
            <p className="eyebrow !text-white/60">Rendez-vous le 1er janvier 2027</p>
            <p className="mt-3 font-serif text-[30px] leading-[1.12]">
              {flexible
                ? "Ton niveau libre est choisi. Note chaque jour ce que tu pourras mettre de côté."
                : <>Ton niveau est choisi. Première échéance : <em className="text-accent">{fcfa(level.base_amount)}</em>.</>}
            </p>
            <p className="mt-3 text-sm text-white/65">Tu peux encore changer de niveau librement jusqu’au lancement.</p>
          </Card>
        ) : selected && selectedLevel ? (
          <Card>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow">{label(selected)}</p>
                {selectedFlexible ? (
                  <>
                    <p className="mt-2 text-2xl font-bold leading-tight tracking-tight text-navy">Épargne libre</p>
                    <p className="mt-1 text-sm text-muted">Aucun montant cible {selected === current ? "aujourd’hui" : "pour cette journée"}.</p>
                  </>
                ) : (
                  <>
                    <p className="mt-2 text-[44px] font-bold leading-none tracking-tight tnum">{fcfa(expectedAmount(selectedLevel.base_amount, selected))}</p>
                    <p className="mt-2 text-sm text-muted">à épargner {selected === current ? { daily: "aujourd’hui", weekly: "cette semaine", monthly: "ce mois-ci" }[f] : "pour cette échéance"}</p>
                  </>
                )}
              </div>
              {byIndex.has(selected) && (
                <Badge tone={WORD[byIndex.get(selected)!.answer][1]} className="px-3 py-1.5 text-[13px]">
                  {byIndex.get(selected)!.answer === "no" ? "Rien épargné" : `Épargné : ${fcfa(byIndex.get(selected)!.amount)}`}
                </Badge>
              )}
            </div>
            <div className="mt-5">
              <SavingsMarker
                key={`${f}-${selected}-${selectedLevel.base_amount}-${byIndex.get(selected)?.answer ?? ""}`}
                frequency={f}
                index={selected}
                expected={expectedAmount(selectedLevel.base_amount, selected)}
                flexible={selectedFlexible}
                current={byIndex.get(selected)}
              />
            </div>
          </Card>
        ) : (
          <Notice>Aucune échéance à marquer pour le moment.</Notice>
        )}

        {previous && selected !== previous && (
          <Link href={link({ e: previous })} scroll={false} className="block">
            <Notice tone="accent">
              Tu n’as pas encore marqué l’échéance précédente ({label(previous).toLowerCase()}). <span className="font-semibold underline underline-offset-4">La marquer maintenant</span>
            </Notice>
          </Link>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-3xl border border-line/60 bg-surface p-4">
            <p className="text-xs font-medium text-muted">Épargne réelle</p>
            <p className="mt-1 text-[22px] font-bold tracking-tight text-brand tnum">{fcfa(stats.savings_total)}</p>
          </div>
          <div className="rounded-3xl border border-line/60 bg-surface p-4">
            <p className="text-xs font-medium text-muted">Régularité</p>
            <p className="mt-1 text-[22px] font-bold tracking-tight tnum">{stats.savings_pct} %</p>
          </div>
        </div>

        {target !== null ? (
          <Card>
            <CardTitle>Vers mon objectif de l’année</CardTitle>
            <Progress value={(stats.savings_total / target) * 100} tone="brand" className="h-2.5" />
            <p className="mt-3 text-sm text-muted tnum">
              <strong className="font-semibold text-ink">{fcfa(stats.savings_total)}</strong> sur {fcfa(target)} au 31 décembre 2027.
            </p>
          </Card>
        ) : (
          <Card>
            <CardTitle>Mon épargne libre</CardTitle>
            <p className="text-sm leading-relaxed text-muted">
              Chaque montant positif enregistré compte comme une journée réussie. Tu as mis de côté <strong className="font-semibold text-ink tnum">{fcfa(stats.savings_total)}</strong> au total.
            </p>
          </Card>
        )}

        <Card>
          <CardTitle>Mon calendrier</CardTitle>
          {f === "daily" ? (
            <>
              <Stepper
                prev={month > 1 ? link({ m: month - 1 }) : undefined}
                next={month < 12 ? link({ m: month + 1 }) : undefined}
                label={<p className="font-semibold tracking-tight text-navy">{capitalize(monthName(month))} 2027</p>}
              />
              <div className="mt-4 grid grid-cols-7 gap-1.5 text-center">
                {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
                  <span key={i} className="pb-1 text-[11px] font-semibold text-faint">{d}</span>
                ))}
                {Array.from({ length: (weekdayOf(monthStart(month)) + 6) % 7 }, (_, i) => <span key={`b${i}`} />)}
                {Array.from({ length: Number(monthEnd(month).slice(8)) }, (_, k) => {
                  const i = dayOfYear(monthStart(month)) + k;
                  const entry = byIndex.get(i);
                  const dayLevel = levelFor(segments, f, i);
                  const dayFlexible = dayLevel ? isFlexibleLevel(f, dayLevel.base_amount) : false;
                  const cls = cx(
                    "grid aspect-square place-content-center justify-items-center rounded-full text-[13px] font-semibold tnum transition-transform",
                    entry ? TONE[entry.answer] : periodStart(f, i) > today ? "text-faint/60" : "bg-paper text-ink/70",
                    i === current && "outline-dashed outline-[1.5px] outline-offset-2 outline-brand",
                    i === selected && i !== current && "ring-2 ring-accent ring-offset-2 ring-offset-surface",
                  );
                  const dayContent = (
                    <>
                      <span>{k + 1}</span>
                      {dayFlexible && entry && (
                        <span className="max-w-full truncate px-0.5 text-[8px] leading-none">
                          {entry.answer === "no" ? "—" : num(entry.amount)}
                        </span>
                      )}
                    </>
                  );
                  return canMark(i) ? (
                    <Link
                      key={i}
                      href={link({ e: i })}
                      scroll={false}
                      aria-label={dayFlexible
                        ? `${label(i)} : ${entry ? entry.answer === "no" ? "rien épargné" : `${fcfa(entry.amount)} épargnés` : "aucun montant noté"}`
                        : `${label(i)} : ${fcfa(expectedAmount(dayLevel?.base_amount ?? level.base_amount, i))}`}
                      className={cx(cls, "active:scale-95")}
                    >
                      {dayContent}
                    </Link>
                  ) : (
                    <span key={i} className={cls}>{dayContent}</span>
                  );
                })}
              </div>
            </>
          ) : (
            <div className={cx("grid gap-1.5", f === "weekly" ? "grid-cols-4 sm:grid-cols-6" : "grid-cols-3 sm:grid-cols-4")}>
              {Array.from({ length: count }, (_, k) => {
                const i = k + 1;
                const entry = byIndex.get(i);
                const cls = cx(
                  "rounded-2xl px-2 py-2.5 text-center",
                  entry ? TONE[entry.answer] : periodStart(f, i) > today ? "border border-line/70 text-faint" : "bg-paper text-ink/75",
                  i === current && "ring-2 ring-brand ring-offset-2 ring-offset-surface",
                );
                const body = (
                  <>
                    <span className="block text-xs font-bold">{f === "weekly" ? `S${i}` : capitalize(monthName(i)).slice(0, 4)}</span>
                    <span className="block text-[10.5px] opacity-80 tnum">{num(expectedAmount(level.base_amount, i))}</span>
                  </>
                );
                return canMark(i) ? (
                  <Link key={i} href={link({ e: i })} scroll={false} aria-label={label(i)} className={cls}>{body}</Link>
                ) : (
                  <div key={i} className={cls}>{body}</div>
                );
              })}
            </div>
          )}
          <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
            {!flexible && <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-ok" /> OUI</li>}
            <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-accent" /> Libre</li>
            <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-no" /> NON</li>
            <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full outline-dashed outline-[1.5px] outline-offset-1 outline-brand" /> Échéance en cours</li>
          </ul>
        </Card>

        <div className="flex gap-3 rounded-3xl bg-brand-50 p-4 text-sm leading-relaxed text-navy">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden="true" />
          <p>
            <strong className="font-semibold text-ink">La plateforme ne garde pas ton argent.</strong> Elle sert uniquement à noter et à suivre ton épargne. Ton argent reste là où tu le places : compte d’épargne, compte mobile money réservé à l’épargne, tontine ou tirelire.
          </p>
        </div>
      </div>
    </Page>
  );
}
