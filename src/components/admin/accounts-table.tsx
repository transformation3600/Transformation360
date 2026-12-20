"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AccountButtons, type CodeOption } from "@/components/admin/actions";
import { Badge, Empty } from "@/components/ui";
import { cx } from "@/lib/format";

export type AccountRow = {
  id: string;
  name: string;
  email: string;
  whatsapp: string;
  place: string;
  institution: string | null;
  code: string | null;
  joined: string;
  suspended: boolean;
  /** Compte créé sans code d'accès, pas encore activé. */
  pending: boolean;
  /** Demande de code à l'équipe : son état, ou null s'il n'y en a pas. */
  request: string | null;
};

const STATUSES = [
  { key: "all", label: "Tous" },
  { key: "active", label: "Actifs" },
  { key: "pending", label: "Non activés" },
  { key: "suspended", label: "Suspendus" },
] as const;

// Recherche tolérante : sans accents ni majuscules.
const stateOf = (row: AccountRow) => (row.suspended ? "suspended" : row.pending ? "pending" : "active");

const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Tableau des comptes, avec recherche et filtre par statut. Sur téléphone, chaque ligne devient une fiche. */
export function AccountsTable({ rows, codes }: { rows: AccountRow[]; codes: CodeOption[] }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<(typeof STATUSES)[number]["key"]>("all");

  const indexed = useMemo(() => rows.map((row) => ({ row, text: fold([row.name, row.email, row.whatsapp, row.place, row.institution, row.code].filter(Boolean).join(" ")) })), [rows]);
  // Chaque mot saisi doit se retrouver quelque part dans la ligne.
  const words = fold(query).split(/\s+/).filter(Boolean);
  const shown = indexed
    .filter(({ row, text }) => (status === "all" || status === stateOf(row)) && words.every((word) => text.includes(word)))
    .map(({ row }) => row);
  const counts = { all: rows.length, active: 0, pending: 0, suspended: 0 };
  for (const row of rows) counts[stateOf(row)]++;

  return (
    <div className="overflow-hidden rounded-card border border-line/60 bg-surface">
      <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Nom, mail, ville, code…"
            aria-label="Rechercher un compte"
            className="field !py-2.5 !pl-10 !text-sm"
          />
        </div>
        <div role="group" aria-label="Filtrer par statut" className="flex flex-wrap gap-1.5">
          {STATUSES.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-pressed={status === s.key}
              onClick={() => setStatus(s.key)}
              className={cx("rounded-full px-3.5 py-2 text-[13px] font-medium transition-colors", status === s.key ? "bg-navy text-white" : "bg-paper text-ink/75 hover:text-ink")}
            >
              {s.label} <span className="tnum opacity-70">{counts[s.key]}</span>
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="p-4">
          <Empty title="Aucun compte ne correspond.">Modifie la recherche ou le filtre de statut.</Empty>
        </div>
      ) : (
        <table className="block w-full text-left md:table">
          <thead className="hidden md:table-header-group">
            <tr className="border-b border-line bg-paper/60 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
              <th scope="col" className="px-4 py-3 font-semibold">Participant</th>
              <th scope="col" className="px-3 py-3 font-semibold">Coordonnées</th>
              <th scope="col" className="px-3 py-3 font-semibold">Inscription</th>
              <th scope="col" className="px-3 py-3 font-semibold">Statut</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="block divide-y divide-line md:table-row-group">
            {shown.map((row) => (
              <tr key={row.id} className="block p-4 transition-colors md:table-row md:p-0 md:hover:bg-paper/50">
                <td className="block md:table-cell md:px-4 md:py-3.5 md:align-top">
                  <Link href={`/admin/suivi/${row.id}`} className="font-semibold text-navy underline-offset-4 hover:underline">{row.name}</Link>
                  <p className="text-[13px] text-muted [overflow-wrap:anywhere]">{row.email}</p>
                </td>
                <td className="mt-1.5 block text-[13px] md:mt-0 md:table-cell md:px-3 md:py-3.5 md:align-top">
                  <p className="whitespace-nowrap text-ink tnum">{row.whatsapp}</p>
                  <p className="text-muted">{[row.place, row.institution].filter(Boolean).join(" · ") || "—"}</p>
                </td>
                <td className="mt-1.5 block text-[13px] md:mt-0 md:table-cell md:px-3 md:py-3.5 md:align-top">
                  <p className="whitespace-nowrap text-ink">{row.joined}</p>
                  <p className="text-muted">Code <span className="font-medium tnum">{row.code ?? "—"}</span></p>
                </td>
                <td className="mt-2.5 block md:mt-0 md:table-cell md:px-3 md:py-3.5 md:align-top">
                  <Badge tone={row.suspended ? "no" : row.pending ? "accent" : "ok"}>{row.suspended ? "Suspendu" : row.pending ? "Non activé" : "Actif"}</Badge>
                  {row.pending && row.request && <p className="mt-1.5 text-xs font-medium text-accent-deep">{row.request}</p>}
                </td>
                <td className="mt-3 block md:mt-0 md:table-cell md:px-4 md:py-3 md:align-top">
                  <AccountButtons compact id={row.id} name={row.name} suspended={row.suspended} pending={row.pending} codes={codes} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="border-t border-line px-4 py-3 text-[13px] text-muted tnum" aria-live="polite">
        {shown.length} compte{shown.length > 1 ? "s" : ""} affiché{shown.length > 1 ? "s" : ""} sur {rows.length}
      </p>
    </div>
  );
}
