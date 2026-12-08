import { ArrowDownLeft, ArrowRight, ArrowUpRight, CalendarCheck, ChevronLeft, ChevronRight, ListTodo, PiggyBank, Trophy, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { Badge, Card, CardTitle, Progress, Ring } from "@/components/ui";
import { cx } from "@/lib/format";

// Aperçus de l'application pour la page d'accueil. Chaque écran reprend les
// classes des vraies pages (aujourdhui, epargne, reporting) à 375 px de large,
// puis est réduit d'un bloc : la maquette reste fidèle à l'interface.

const W = 375;
const H = 760;

const TABS = [
  ["Aujourd’hui", CalendarCheck],
  ["Planification", ListTodo],
  ["Reporting", Wallet],
  ["Épargne", PiggyBank],
  ["Plus", Trophy],
] as const;

function Phone({ tab, scale = 0.7, className, children }: { tab: number; scale?: number; className?: string; children: ReactNode }) {
  return (
    <div className={cx("shrink-0 rounded-[2.4rem] bg-night p-2 shadow-[0_40px_70px_-30px_rgb(7_26_69/0.6)]", className)} aria-hidden="true">
      <div className="relative overflow-hidden rounded-[1.95rem] bg-paper" style={{ width: W * scale, height: H * scale }}>
        <div className="pointer-events-none absolute left-0 top-0 origin-top-left select-none text-left text-ink" style={{ width: W, height: H, transform: `scale(${scale})` }}>
          {children}
          <div className="absolute inset-x-0 bottom-0 px-3 pb-3">
            <ul className="grid grid-cols-5 rounded-[1.6rem] border border-line/80 bg-surface/95 p-1.5 shadow-[0_18px_40px_-18px_rgb(11_27_63/0.35)]">
              {TABS.map(([label, Icon], i) => (
                <li key={label} className={cx("flex flex-col items-center gap-1 rounded-2xl py-2 text-[10.5px] font-medium", i === tab ? "bg-brand-50 text-brand" : "text-muted")}>
                  <Icon className="size-[22px]" strokeWidth={i === tab ? 2.2 : 1.7} />
                  {label}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function Steps({ label, tone = "paper" }: { label: ReactNode; tone?: "paper" | "night" }) {
  const look = cx("grid size-11 shrink-0 place-items-center rounded-2xl", tone === "night" ? "bg-white/10 text-white" : "border border-line bg-surface text-navy");
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={look}><ChevronLeft className="size-5" /></span>
      <div className="text-center">{label}</div>
      <span className={cx(look, "opacity-30")}><ChevronRight className="size-5" /></span>
    </div>
  );
}

function Title({ eyebrow, title, accent, action }: { eyebrow: string; title: string; accent: string; action?: ReactNode }) {
  return (
    <div className="mb-7 flex items-start justify-between gap-4">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <p className="mt-1.5 text-[32px] font-semibold leading-[1.08] tracking-tight text-navy">
          {title} <span className="font-serif text-[1.1em] font-normal italic text-brand">{accent}</span>
        </p>
      </div>
      {action}
    </div>
  );
}

function Money({ last = "Solde" }: { last?: string }) {
  return (
    <div className="grid grid-cols-3 gap-2.5">
      <div className="rounded-3xl border border-line/80 bg-surface p-4">
        <p className="text-xs font-medium text-muted">Entrées</p>
        <p className="mt-1 text-lg font-bold tracking-tight text-ok tnum">2 500 F</p>
      </div>
      <div className="rounded-3xl border border-line/80 bg-surface p-4">
        <p className="text-xs font-medium text-muted">Sorties</p>
        <p className="mt-1 text-lg font-bold tracking-tight text-no tnum">1 650 F</p>
      </div>
      <div className="rounded-3xl bg-brand p-4 text-white">
        <p className="text-xs font-medium text-white/70">{last}</p>
        <p className="mt-1 text-lg font-bold tracking-tight tnum">850 F</p>
      </div>
    </div>
  );
}

const OBJECTIVES = [
  ["Réviser le chapitre 3 avant 18 heures", 80, 4, 5],
  ["Faire 30 minutes de sport", 100, 2, 2],
  ["Lire 10 pages de mon livre", 50, 1, 2],
] as const;

export function TodayScreen(props: { scale?: number; className?: string }) {
  return (
    <Phone tab={0} {...props}>
      <div className="relative overflow-hidden rounded-b-[2.25rem] bg-night px-4 pb-8 pt-6 text-white">
        <div className="absolute -right-24 -top-28 size-80 rounded-full bg-brand/70 blur-[90px]" />
        <div className="relative">
          <Steps tone="night" label={<p className="text-sm text-white/70">Lundi 4 janvier 2027</p>} />
          <div className="mt-7 flex items-center justify-between gap-5">
            <div>
              <p className="text-[34px] font-semibold leading-[1.05] tracking-tight">
                Bonjour <span className="font-serif text-[1.1em] font-normal italic text-accent">Mireille.</span>
              </p>
              <p className="mt-3 text-sm leading-relaxed text-white/70">Niveau moyen de la journée : 77 %.</p>
            </div>
            <Ring value={77} size={116} stroke={9}>
              <div>
                <p className="text-[30px] font-bold leading-none tracking-tight tnum">77</p>
                <p className="mt-0.5 text-[10px] font-medium uppercase tracking-widest text-white/60">%</p>
              </div>
            </Ring>
          </div>
          <p className="mt-7 flex h-14 items-center justify-center gap-2 rounded-control bg-accent text-[15px] font-semibold text-accent-ink">
            Ouvrir ma fiche du jour <ArrowRight className="size-4" />
          </p>
        </div>
      </div>
      <div className="space-y-4 px-4 pt-5">
        <Card>
          <CardTitle action={<span className="text-sm font-semibold text-brand">Modifier</span>}>Mes objectifs du jour</CardTitle>
          <ol className="divide-y divide-line">
            {OBJECTIVES.map(([title, pct, done, total], i) => (
              <li key={title} className="py-4 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-medium leading-snug">
                    <span className="mr-2 font-serif text-lg italic text-accent">{i + 1}</span>
                    {title}
                  </p>
                  <Badge tone="ok">{pct} %</Badge>
                </div>
                <Progress value={(done / total) * 100} className="mt-3" />
                <p className="mt-1.5 text-[13px] text-muted">
                  {done} action{done > 1 ? "s" : ""} sur {total}
                </p>
              </li>
            ))}
          </ol>
        </Card>
        <Money />
      </div>
    </Phone>
  );
}

const DAY = { yes: "bg-ok text-white", free: "bg-accent text-accent-ink" } as const;
const MARKED: Record<number, keyof typeof DAY> = { 1: "yes", 2: "yes", 3: "free" };

export function SavingsScreen(props: { scale?: number; className?: string }) {
  return (
    <Phone tab={3} {...props}>
      <div className="px-4 pt-6">
        <Title eyebrow="Niveau 100 F par jour" title="Challenge Épargne" accent="2027." action={<span className="mt-1 shrink-0 rounded-full border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-navy">Changer</span>} />
        <div className="space-y-4">
          <Card>
            <p className="eyebrow">Lundi 4 janvier 2027</p>
            <p className="mt-2 text-[44px] font-bold leading-none tracking-tight tnum">400 F</p>
            <p className="mt-2 text-sm text-muted">à épargner aujourd’hui</p>
            <div className="mt-5 grid grid-cols-3 gap-2">
              {["OUI", "Libre", "NON"].map((a, i) => (
                <span key={a} className={cx("grid h-13 place-items-center rounded-2xl text-sm font-bold tracking-wide", i === 0 ? "bg-ok text-white" : "border border-line bg-surface text-ink/75")}>
                  {a}
                </span>
              ))}
            </div>
          </Card>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-3xl bg-brand p-4 text-white">
              <p className="text-xs font-medium text-white/70">Épargne réelle</p>
              <p className="mt-1 text-[22px] font-bold tracking-tight tnum">450 F</p>
            </div>
            <div className="rounded-3xl border border-line/80 bg-surface p-4">
              <p className="text-xs font-medium text-muted">Régularité</p>
              <p className="mt-1 text-[22px] font-bold tracking-tight tnum">100 %</p>
            </div>
          </div>
          <Card>
            <CardTitle>Mon calendrier</CardTitle>
            <Steps label={<p className="font-semibold tracking-tight text-navy">Janvier 2027</p>} />
            <div className="mt-4 grid grid-cols-7 gap-1.5 text-center">
              {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
                <span key={i} className="pb-1 text-[11px] font-semibold text-faint">{d}</span>
              ))}
              {/* Le 1er janvier 2027 tombe un vendredi. */}
              {Array.from({ length: 4 }, (_, i) => <span key={`b${i}`} />)}
              {Array.from({ length: 31 }, (_, k) => {
                const d = k + 1;
                return (
                  <span
                    key={d}
                    className={cx(
                      "grid aspect-square place-items-center rounded-xl text-[13px] font-semibold tnum",
                      MARKED[d] ? DAY[MARKED[d]] : d > 4 ? "text-faint/60" : "bg-paper text-ink/70",
                      d === 4 && "ring-2 ring-brand ring-offset-2 ring-offset-surface",
                    )}
                  >
                    {d}
                  </span>
                );
              })}
            </div>
          </Card>
        </div>
      </div>
    </Phone>
  );
}

const MOVES = [
  ["Vente du jour", true, "2 500 F"],
  ["Transport", false, "600 F"],
  ["Repas de midi", false, "1 050 F"],
] as const;

export function ReportingScreen(props: { scale?: number; className?: string }) {
  return (
    <Phone tab={2} {...props}>
      <div className="px-4 pt-6">
        <Title eyebrow="Chaque franc compte" title="Mon reporting" accent="financier." />
        <div className="space-y-4">
          <Steps label={<p className="font-semibold tracking-tight text-navy">Aujourd’hui</p>} />
          <Money last="Solde du jour" />
          <Card>
            <CardTitle>Mes mouvements du jour</CardTitle>
            <ul className="divide-y divide-line">
              {MOVES.map(([label, income, amount]) => (
                <li key={label} className="flex items-center gap-3 py-3.5 first:pt-0 last:pb-0">
                  <span className={cx("grid size-10 shrink-0 place-items-center rounded-2xl", income ? "bg-ok-50 text-ok" : "bg-no-50 text-no")}>
                    {income ? <ArrowDownLeft className="size-[18px]" /> : <ArrowUpRight className="size-[18px]" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium leading-snug">{label}</p>
                    <p className="text-xs text-muted">{income ? "Entrée" : "Sortie"}</p>
                  </div>
                  <p className={cx("font-bold tnum", income ? "text-ok" : "text-ink")}>{amount}</p>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardTitle action={<span className="text-xs text-muted">1 – 7 janv.</span>}>Bilan de la semaine 1</CardTitle>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div>
                <dt className="text-xs text-muted">Total reçu</dt>
                <dd className="text-lg font-bold tracking-tight text-ok tnum">9 000 F</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Total dépensé</dt>
                <dd className="text-lg font-bold tracking-tight text-no tnum">5 400 F</dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>
    </Phone>
  );
}
