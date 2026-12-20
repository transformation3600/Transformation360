import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AccountButtons, CodeRequestButtons, NudgeButton } from "@/components/admin/actions";
import { Badge, Card, CardTitle, Notice, Stat } from "@/components/ui";
import { type CodeRequest, codeOptions, getCodeRequests, getCodes, getParticipants } from "@/lib/admin-data";
import { levelText } from "@/lib/admin-filters";
import { requireAdmin } from "@/lib/dal";
import { dateOfTimestamp, formatMedium, formatShort, seenLabel } from "@/lib/dates";
import { fcfa } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Fiche participant" };

type Week = { week_start: string; sheets_filled: number; avg_level: number | null; saved: number };

export default async function ParticipantPage({ params }: PageProps<"/admin/suivi/[id]">) {
  const [, { id }] = await Promise.all([requireAdmin(), params]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const p = (await getParticipants()).find((x) => x.id === id);
  if (!p) notFound();

  const pending = p.status === "pending";
  const [codes, requests] = pending ? await Promise.all([getCodes(), getCodeRequests()]) : [[], new Map<string, CodeRequest>()];
  const request = requests.get(p.id);

  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_participant_timeline", { p_user: id });
  const weeks = ((data ?? []) as Week[]).map((w) => ({ ...w, saved: Number(w.saved) }));
  const maxSaved = Math.max(1, ...weeks.map((w) => w.saved));

  return (
    <>
      <Link href="/admin/suivi" className="-ml-1 mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink">
        <ChevronLeft className="size-4" aria-hidden="true" /> Suivi
      </Link>
      <header className="mb-6 animate-rise">
        <h1 className="flex flex-wrap items-center gap-3 text-[32px] font-semibold leading-[1.08] tracking-tight text-navy sm:text-[40px]">
          {p.first_name} {p.last_name}
          <Badge tone={p.status === "active" ? "ok" : p.status === "pending" ? "accent" : "no"}>{p.status === "active" ? "Actif" : p.status === "pending" ? "Non activé" : "Suspendu"}</Badge>
        </h1>
        <p className="mt-2 text-muted">{[p.institution, p.city, p.country].filter(Boolean).join(" · ")}</p>
        <p className="text-sm text-muted">{p.email} · <span className="tnum">{p.whatsapp}</span></p>
        <p className="text-sm text-muted">Session {p.session_name ?? "—"} ({p.code ?? "—"}) · inscrit le {formatMedium(dateOfTimestamp(p.created_at))} · {seenLabel(p.last_seen_at)}</p>
      </header>

      <div className="space-y-4 stagger">
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <Stat tone="brand" label="Score de régularité" value={p.score} />
          <Stat label="Fiches remplies" value={`${p.sheets_pct} %`} />
          <Stat label="Régularité de l’épargne" value={`${p.savings_pct} %`} hint={levelText(p)} />
          <Stat label="Épargne cumulée" value={fcfa(p.savings_total)} />
        </div>

        <Card>
          <CardTitle>Les huit dernières semaines</CardTitle>
          <div className="grid grid-cols-8 items-end gap-1.5 sm:gap-3">
            {weeks.map((w) => (
              <div key={w.week_start} className="text-center">
                <div className="flex h-28 items-end justify-center gap-1">
                  <div className="w-2.5 rounded-full bg-brand sm:w-3.5" style={{ height: `${Math.max(4, (w.sheets_filled / 7) * 100)}%` }} title={`${w.sheets_filled} fiche(s) sur 7`} />
                  <div className="w-2.5 rounded-full bg-accent sm:w-3.5" style={{ height: `${Math.max(4, (w.saved / maxSaved) * 100)}%` }} title={fcfa(w.saved)} />
                </div>
                <p className="mt-2 text-[10px] leading-tight text-muted">{formatShort(w.week_start)}</p>
                <p className="text-[11px] font-semibold tnum">{w.sheets_filled}/7</p>
                <p className="text-[10px] text-faint tnum">{w.avg_level !== null ? `${w.avg_level} %` : "—"}</p>
              </div>
            ))}
          </div>
          <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
            <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-brand" /> Fiches remplies sur 7 jours</li>
            <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-accent" /> Épargne notée</li>
            <li>Dernière ligne : niveau moyen d’atteinte</li>
          </ul>
        </Card>

        <Notice>Par respect de la vie privée, les leçons, les ressentis et le détail du reporting financier de ce participant ne sont pas visibles ici.</Notice>

        <Card tone="flat" className="space-y-3">
          <CardTitle className="!mb-0">Actions</CardTitle>
          {p.status === "active" && <NudgeButton id={p.id} />}
          {pending && (
            <p className="text-sm leading-relaxed text-muted">
              {request ? `Ce participant a demandé un code le ${formatMedium(dateOfTimestamp(request.at))}${request.status === "contacted" ? " : il a été contacté" : request.status === "declined" ? " : la demande a été classée" : ""}. ` : ""}Compte créé sans code : active-le pour le rattacher à une session.
            </p>
          )}
          {pending && request && !request.status && <CodeRequestButtons id={p.id} />}
          <AccountButtons id={p.id} name={`${p.first_name} ${p.last_name}`} suspended={p.status === "suspended"} pending={pending} codes={codeOptions(codes)} />
        </Card>
      </div>
    </>
  );
}
