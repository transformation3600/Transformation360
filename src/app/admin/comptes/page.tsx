import type { Metadata } from "next";
import { AccountsTable } from "@/components/admin/accounts-table";
import { AdminTitle } from "@/components/admin/title";
import { Empty } from "@/components/ui";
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
        <div className="animate-rise">
          <AccountsTable
            rows={people.map((p) => ({
              id: p.id,
              name: `${p.first_name} ${p.last_name}`,
              email: p.email,
              whatsapp: p.whatsapp,
              place: [p.country, p.city].filter(Boolean).join(" · "),
              institution: p.institution ?? null,
              code: p.code ?? null,
              joined: formatMedium(dateOfTimestamp(p.created_at)),
              suspended: p.status === "suspended",
            }))}
          />
        </div>
      )}
    </>
  );
}
