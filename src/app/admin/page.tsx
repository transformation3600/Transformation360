import { BookOpen, GraduationCap, KeyRound, LockKeyhole, PiggyBank, Send, UserCheck, UserPlus, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { CodeRequestButtons, NudgeButton } from "@/components/admin/actions";
import { AdminTitle } from "@/components/admin/title";
import { Badge, Card, CardTitle, Empty, LinkButton } from "@/components/ui";
import { getCodeRequests, getParticipants } from "@/lib/admin-data";
import { requireAdmin } from "@/lib/dal";
import { addDays, dateOfTimestamp, diffDays, seenLabel, todayWAT } from "@/lib/dates";
import { cx, fcfa } from "@/lib/format";

function Kpi({ icon: Icon, label, value, hint, tone = "plain" }: { icon: LucideIcon; label: string; value: ReactNode; hint?: ReactNode; tone?: "plain" | "brand" }) {
  const dark = tone === "brand";
  return (
    <div className={cx("rounded-3xl p-4 sm:p-5", dark ? "bg-brand text-white" : "border border-line/60 bg-surface")}>
      <span className={cx("grid size-10 place-items-center rounded-full", dark ? "bg-white/15 text-white" : "bg-brand-50 text-brand")}>
        <Icon className="size-5" strokeWidth={1.9} aria-hidden="true" />
      </span>
      <p className="mt-4 text-[26px] font-bold leading-none tracking-tight tnum">{value}</p>
      <p className={cx("mt-1.5 text-[13px] font-medium", dark ? "text-white/75" : "text-muted")}>{label}</p>
      {hint && <p className={cx("mt-0.5 text-xs", dark ? "text-white/60" : "text-faint")}>{hint}</p>}
    </div>
  );
}

const SHORTCUTS: Array<{ href: string; label: string; text: string; icon: LucideIcon }> = [
  { href: "/admin/codes", label: "Créer un code d’accès", text: "Ouvrir une nouvelle session", icon: KeyRound },
  { href: "/admin/rappels", label: "Envoyer un message", text: "Rappel ou annonce au groupe", icon: Send },
  { href: "/admin/formations", label: "Ajouter une formation", text: "Coller un lien YouTube", icon: GraduationCap },
  { href: "/admin/livres", label: "Ajouter un livre", text: "Déposer un PDF", icon: BookOpen },
];

export default async function AdminHome() {
  const { profile } = await requireAdmin();
  const [people, requests] = await Promise.all([getParticipants(), getCodeRequests()]);
  const today = todayWAT();
  // Comptes créés sans code : ceux qui demandent un code passent en premier.
  const notActivated = people.filter((p) => p.status === "pending");
  const asking = notActivated
    .filter((p) => requests.get(p.id)?.status === null)
    .sort((a, b) => (requests.get(a.id)!.at < requests.get(b.id)!.at ? 1 : -1));
  const active = people.filter((p) => p.status === "active");
  const weekAgo = addDays(today, -6);
  const seenToday = active.filter((p) => p.last_seen_at && dateOfTimestamp(p.last_seen_at) === today).length;
  const newcomers = people.filter((p) => dateOfTimestamp(p.created_at) >= weekAgo).length;
  const seenPct = active.length ? Math.round((seenToday / active.length) * 100) : 0;

  // À relancer : régularité sous 50 %, ou pas de connexion depuis trois jours.
  const toNudge = active
    .filter((p) => p.sheets_pct < 50 || p.savings_pct < 50 || !p.last_seen_at || diffDays(today, dateOfTimestamp(p.last_seen_at)) >= 3)
    .sort((a, b) => a.score - b.score)
    .slice(0, 30);

  return (
    <>
      <AdminTitle title={`Bonjour ${profile.first_name}.`} accent="Voici le groupe.">L’essentiel du jour, et les participants qui ont besoin d’un coup de pouce.</AdminTitle>
      <div className="space-y-4 stagger">
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <Kpi tone="brand" icon={Users} label="Participants actifs" value={active.length} hint={notActivated.length > 0 ? `${notActivated.length} non activé${notActivated.length > 1 ? "s" : ""} · ${people.length} comptes` : `${people.length} compte${people.length > 1 ? "s" : ""} au total`} />
          <Kpi icon={UserCheck} label="Connectés aujourd’hui" value={seenToday} hint={active.length ? `${seenPct} % du groupe` : undefined} />
          <Kpi icon={UserPlus} label="Nouveaux cette semaine" value={newcomers} hint="Sur les 7 derniers jours" />
          <Kpi icon={PiggyBank} label="Épargne déclarée" value={fcfa(people.reduce((s, p) => s + p.savings_total, 0))} hint="Cumul du groupe" />
        </div>

        <section aria-label="Raccourcis" className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {SHORTCUTS.map((s) => (
            <Link key={s.href} href={s.href} className="group rounded-3xl border border-line/60 bg-surface p-4 transition-colors hover:border-brand/40">
              <span className="grid size-10 place-items-center rounded-full bg-accent text-accent-ink transition-transform duration-200 group-hover:scale-105">
                <s.icon className="size-5" strokeWidth={1.9} aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-semibold leading-snug text-navy">{s.label}</p>
              <p className="mt-0.5 text-xs text-muted">{s.text}</p>
            </Link>
          ))}
        </section>

        {notActivated.length > 0 && (
          <Card>
            <CardTitle action={<Badge tone="accent">{notActivated.length}</Badge>}>Comptes non activés</CardTitle>
            <p className="-mt-2 text-sm leading-relaxed text-muted">
              Créés sans code d’accès : ils découvrent la plateforme sans pouvoir l’utiliser.{" "}
              {asking.length > 0 ? `${asking.length} ${asking.length > 1 ? "demandent" : "demande"} un code et ${asking.length > 1 ? "attendent" : "attend"} ta réponse.` : "Aucune demande de code en attente."}
            </p>
            {asking.length > 0 && (
              <ul className="mt-4 divide-y divide-line">
                {asking.slice(0, 12).map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-50 text-accent-deep">
                      <LockKeyhole className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/admin/suivi/${p.id}`} className="block truncate font-semibold underline-offset-4 hover:underline">{p.first_name} {p.last_name}</Link>
                      <p className="truncate text-[13px] text-muted tnum">{p.whatsapp} · {[p.city, p.country].filter(Boolean).join(", ")} · demandé {seenLabel(requests.get(p.id)!.at).replace(/^vu /i, "")}</p>
                    </div>
                    <CodeRequestButtons id={p.id} />
                  </li>
                ))}
              </ul>
            )}
            <LinkButton href="/admin/comptes" size="sm" variant="outline" className="mt-4">Voir tous les comptes</LinkButton>
          </Card>
        )}

        <Card>
          <CardTitle action={toNudge.length > 0 ? <Badge tone="accent">{toNudge.length}</Badge> : undefined}>À relancer</CardTitle>
          {toNudge.length === 0 ? (
            <Empty title="Personne à relancer.">Tout le groupe est régulier et s’est connecté récemment.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {toNudge.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-3.5 first:pt-0 last:pb-0">
                  <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-navy">
                    {(p.first_name[0] ?? "").toUpperCase()}{(p.last_name[0] ?? "").toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/suivi/${p.id}`} className="block truncate font-semibold underline-offset-4 hover:underline">{p.first_name} {p.last_name}</Link>
                    <p className="truncate text-[13px] text-muted tnum">Fiches {p.sheets_pct} % · Épargne {p.savings_pct} % · {seenLabel(p.last_seen_at)}</p>
                  </div>
                  <NudgeButton id={p.id} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
