import type { Metadata } from "next";
import { AccountButtons } from "@/components/admin/actions";
import { AdminTitle } from "@/components/admin/title";
import { Badge, Card, Empty } from "@/components/ui";
import { getParticipants } from "@/lib/admin-data";
import { requireAdmin } from "@/lib/dal";
import { dateOfTimestamp, formatMedium } from "@/lib/dates";

export const metadata: Metadata = { title: "Comptes" };

export default async function AccountsPage() {
  await requireAdmin();
  const people = await getParticipants(); // déjà triés : les plus récents en premier

  return (
    <>
      <AdminTitle title="Comptes" accent="des participants.">
        Les comptes s’activent seuls grâce au code de formation. Tu peux suspendre un compte, ce qui bloque l’accès sans effacer les données, ou le supprimer.
      </AdminTitle>
      {people.length === 0 ? (
        <Empty title="Aucune inscription pour le moment.">Crée un code d’accès et remets-le pendant la formation.</Empty>
      ) : (
        <div className="grid gap-3 stagger lg:grid-cols-2">
          {people.map((p) => (
            <Card key={p.id} tone="flat">
              <div className="flex items-center gap-2.5">
                <p className="truncate text-lg font-semibold tracking-tight text-navy">{p.first_name} {p.last_name}</p>
                <Badge tone={p.status === "active" ? "ok" : "no"}>{p.status === "active" ? "Actif" : "Suspendu"}</Badge>
              </div>
              <dl className="mt-2 space-y-0.5 text-[13px] text-muted">
                <dd>{[p.country, p.city, p.institution].filter(Boolean).join(" · ")}</dd>
                <dd className="break-all">{p.email} · <span className="tnum">{p.whatsapp}</span></dd>
                <dd>Code {p.code ?? "—"} · inscrit le {formatMedium(dateOfTimestamp(p.created_at))}</dd>
              </dl>
              <div className="mt-4">
                <AccountButtons id={p.id} name={`${p.first_name} ${p.last_name}`} suspended={p.status === "suspended"} />
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
