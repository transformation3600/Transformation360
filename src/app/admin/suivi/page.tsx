import { Download, ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminTitle } from "@/components/admin/title";
import { Badge, Card, Empty, Progress, buttonClass } from "@/components/ui";
import { getParticipants } from "@/lib/admin-data";
import { applyFilters, levelKey, levelText, readFilters } from "@/lib/admin-filters";
import { requireAdmin } from "@/lib/dal";
import { seenLabel } from "@/lib/dates";
import { fcfa } from "@/lib/format";

export const metadata: Metadata = { title: "Suivi" };

const uniq = (values: Array<string | null>) => [...new Set(values.filter((v): v is string => Boolean(v)))].sort((a, b) => a.localeCompare(b, "fr"));

function Select({ name, label, value, options }: { name: string; label: string; value: string; options: Array<[string, string]> }) {
  return (
    <label className="block text-xs font-medium text-muted">
      {label}
      <span className="relative mt-1 block">
        <select name={name} defaultValue={value} className="field cursor-pointer appearance-none !py-2.5 !pr-9 !text-sm">
          <option value="">Tous</option>
          {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      </span>
    </label>
  );
}

export default async function SuiviPage({ searchParams }: PageProps<"/admin/suivi">) {
  const [, params] = await Promise.all([requireAdmin(), searchParams]);
  const people = await getParticipants();
  const filters = readFilters(params);
  const list = applyFilters(people, filters);
  const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
  const levels = new Map(people.filter((p) => levelKey(p)).map((p) => [levelKey(p), levelText(p)]));

  return (
    <>
      <AdminTitle
        title="Suivi"
        accent="des participants."
        action={
          <a href={`/api/admin/export${query ? `?${query}` : ""}`} className={buttonClass({ variant: "outline", size: "sm" })}>
            <Download className="size-4" aria-hidden="true" /> Exporter (tableur)
          </a>
        }
      >
        Les indicateurs de régularité. Les leçons, les ressentis et le détail du reporting restent privés.
      </AdminTitle>

      <form method="get" className="mb-5 grid grid-cols-2 gap-2.5 rounded-card border border-line/80 bg-surface p-4 sm:grid-cols-3 lg:grid-cols-6">
        <Select name="session" label="Session" value={filters.session} options={uniq(people.map((p) => p.code)).map((c) => [c, c])} />
        <Select name="pays" label="Pays" value={filters.pays} options={uniq(people.map((p) => p.country)).map((c) => [c, c])} />
        <Select name="ville" label="Ville" value={filters.ville} options={uniq(people.map((p) => p.city)).map((c) => [c, c])} />
        <Select name="niveau" label="Niveau" value={filters.niveau} options={[...levels.entries()]} />
        <label className="block text-xs font-medium text-muted">
          Tri
          <span className="relative mt-1 block">
            <select name="tri" defaultValue={filters.tri} className="field cursor-pointer appearance-none !py-2.5 !pr-9 !text-sm">
              <option value="">Plus récents</option>
              <option value="haut">Plus réguliers</option>
              <option value="bas">Moins réguliers</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          </span>
        </label>
        <button type="submit" className={buttonClass({ size: "md" }) + " self-end"}>Filtrer</button>
      </form>

      {list.length === 0 ? (
        <Empty title="Aucun participant ne correspond à ces filtres." />
      ) : (
        <div className="grid gap-3 stagger lg:grid-cols-2">
          {list.map((p) => (
            <Link key={p.id} href={`/admin/suivi/${p.id}`} className="block rounded-card transition-transform active:scale-[0.99]">
              <Card tone="flat" className="h-full hover:border-brand/40">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 truncate text-lg font-semibold tracking-tight text-navy">
                      {p.first_name} {p.last_name}
                      {p.status === "suspended" && <Badge tone="no">Suspendu</Badge>}
                      {p.status === "pending" && <Badge tone="accent">Non activé</Badge>}
                    </p>
                    <p className="truncate text-[13px] text-muted">{[p.institution, levelText(p)].filter(Boolean).join(" · ")}</p>
                  </div>
                  <p className="shrink-0 text-xs text-muted">{seenLabel(p.last_seen_at)}</p>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-4">
                  <div>
                    <p className="mb-1.5 text-xs text-muted tnum">Fiches remplies {p.sheets_pct} %</p>
                    <Progress value={p.sheets_pct} tone="brand" />
                  </div>
                  <div>
                    <p className="mb-1.5 text-xs text-muted tnum">Épargne {p.savings_pct} %</p>
                    <Progress value={p.savings_pct} />
                  </div>
                </div>
                <p className="mt-3 text-[13px] text-muted tnum">Épargne cumulée : <strong className="font-semibold text-ink">{fcfa(p.savings_total)}</strong></p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
