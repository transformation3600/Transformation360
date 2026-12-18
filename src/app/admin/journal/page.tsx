import { Activity, ChevronLeft, ChevronRight, Download, LogIn, ShieldAlert, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AdminTitle } from "@/components/admin/title";
import { Badge, buttonClass, Card, Empty, Notice } from "@/components/ui";
import { auditQuery, CATEGORIES, getAuditPage, getAuditSummary, PAGE_SIZE, PERIODS, readAuditFilters } from "@/lib/audit";
import { requireSuperAdmin } from "@/lib/dal";
import { cx } from "@/lib/format";

export const metadata: Metadata = { title: "Journal" };

const DAY = new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Douala", weekday: "long", day: "numeric", month: "long" });
const TIME = new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Douala", hour: "2-digit", minute: "2-digit" });
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Figure({ icon: Icon, label, value, alert }: { icon: LucideIcon; label: string; value: number; alert?: boolean }) {
  return (
    <div className="flex items-center gap-3 rounded-3xl border border-line/60 bg-surface p-4">
      <span className={cx("grid size-10 shrink-0 place-items-center rounded-full", alert ? "bg-no text-white" : "bg-brand-50 text-brand")}>
        <Icon className="size-5" strokeWidth={1.9} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-[22px] font-bold leading-none tracking-tight tnum">{value}</p>
        <p className="mt-1 truncate text-[13px] text-muted">{label}</p>
      </div>
    </div>
  );
}

function Chip({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={cx("rounded-full px-3.5 py-2 text-[13px] font-medium transition-colors", active ? "bg-navy text-white" : "bg-surface text-ink/75 ring-1 ring-inset ring-line hover:text-ink")}
    >
      {children}
    </Link>
  );
}

export default async function AuditPage({ searchParams }: PageProps<"/admin/journal">) {
  // Réservé au super-administrateur : le journal contient les tentatives de connexion de l'équipe.
  const [, params] = await Promise.all([requireSuperAdmin(), searchParams]);
  const filters = readAuditFilters(params);
  const [{ entries, total, failed }, summary] = await Promise.all([getAuditPage(filters), getAuditSummary()]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const base = "/admin/journal";

  // Regroupement par jour (heure de Douala), dans l'ordre déjà trié.
  const days: Array<{ day: string; items: typeof entries }> = [];
  for (const entry of entries) {
    const day = capitalize(DAY.format(new Date(entry.created_at)));
    const last = days.at(-1);
    if (last?.day === day) last.items.push(entry);
    else days.push({ day, items: [entry] });
  }

  return (
    <>
      <AdminTitle
        title="Journal"
        accent="des actions."
        action={
          <a href={`/api/admin/journal${auditQuery(filters)}`} className={buttonClass({ variant: "outline", size: "sm" })}>
            <Download className="size-4" aria-hidden="true" /> Exporter (tableur)
          </a>
        }
      >
        Connexions de l’équipe, comptes supprimés et gestes sensibles. Le journal est en lecture seule : personne ne peut le modifier.
      </AdminTitle>

      <div className="space-y-4 stagger">
        <div className="grid gap-2.5 sm:grid-cols-3">
          <Figure icon={Activity} label="Événements en 24 h" value={summary.events} />
          <Figure icon={ShieldAlert} label="Échecs en 24 h" value={summary.failures} alert={summary.failures > 0} />
          <Figure icon={LogIn} label="Connexions admin en 24 h" value={summary.logins} />
        </div>

        <div className="space-y-2.5 rounded-card border border-line/60 bg-surface p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 w-20 text-xs font-semibold uppercase tracking-[0.12em] text-muted">Catégorie</span>
            {CATEGORIES.map((c) => <Chip key={c.key} href={`${base}${auditQuery(filters, { categorie: c.key })}`} active={filters.categorie === c.key}>{c.label}</Chip>)}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 w-20 text-xs font-semibold uppercase tracking-[0.12em] text-muted">Période</span>
            {PERIODS.map((p) => <Chip key={p.key} href={`${base}${auditQuery(filters, { periode: p.key })}`} active={filters.periode === p.key}>{p.label}</Chip>)}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 w-20 text-xs font-semibold uppercase tracking-[0.12em] text-muted">Résultat</span>
            <Chip href={`${base}${auditQuery(filters, { echecs: false })}`} active={!filters.echecs}>Tout</Chip>
            <Chip href={`${base}${auditQuery(filters, { echecs: true })}`} active={filters.echecs}>Échecs seulement</Chip>
          </div>
        </div>

        {failed && <Notice tone="no">Le journal n’a pas pu être lu. Recharge la page dans un instant.</Notice>}

        <Card>
          <p className="mb-4 text-sm text-muted tnum" aria-live="polite">
            {total === 0 ? "Aucun événement" : `${total} événement${total > 1 ? "s" : ""}`}
            {pages > 1 && ` · page ${filters.page} sur ${pages}`}
          </p>
          {entries.length === 0 ? (
            <Empty title="Rien à afficher.">Aucun événement ne correspond à ces filtres. Élargis la période ou la catégorie.</Empty>
          ) : (
            <div className="space-y-6">
              {days.map(({ day, items }) => (
                <section key={day}>
                  <h2 className="eyebrow mb-2">{day}</h2>
                  <ul className="divide-y divide-line">
                    {items.map((e) => (
                      <li key={e.id} className="flex gap-3 py-3 first:pt-1 last:pb-0">
                        <time dateTime={e.created_at} className="w-11 shrink-0 pt-0.5 text-[13px] font-medium text-muted tnum">{TIME.format(new Date(e.created_at))}</time>
                        <span aria-hidden="true" className={cx("mt-1.5 size-2 shrink-0 rounded-full", e.tone === "no" ? "bg-no" : e.tone === "ok" ? "bg-ok" : "bg-brand-100")} />
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold leading-snug text-ink">
                            {e.label}
                            {e.tone === "no" && <Badge tone="no">Échec</Badge>}
                          </p>
                          <p className="mt-0.5 text-[13px] leading-snug text-muted">
                            {[e.actor && `Par ${e.actor}`, e.subject && e.subject !== e.actor && `Compte : ${e.subject}`, ...e.details].filter(Boolean).join(" · ") || "Sans autre détail"}
                          </p>
                        </div>
                        <Badge tone="mute" className="hidden self-start sm:inline-flex">{e.category}</Badge>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}

          {pages > 1 && (
            <nav aria-label="Pages du journal" className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-4">
              {filters.page > 1
                ? <Link href={`${base}${auditQuery(filters, { page: filters.page - 1 })}`} className={buttonClass({ variant: "soft", size: "sm" })}><ChevronLeft className="size-4" aria-hidden="true" /> Plus récents</Link>
                : <span />}
              {filters.page < pages
                ? <Link href={`${base}${auditQuery(filters, { page: filters.page + 1 })}`} className={buttonClass({ variant: "soft", size: "sm" })}>Plus anciens <ChevronRight className="size-4" aria-hidden="true" /></Link>
                : <span />}
            </nav>
          )}
        </Card>
      </div>
    </>
  );
}
