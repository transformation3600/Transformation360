import type { Metadata } from "next";
import { CodeForm, CodeToggle } from "@/components/admin/actions";
import { AdminTitle } from "@/components/admin/title";
import { Badge, Card, CardTitle, Empty, Progress } from "@/components/ui";
import { getCodes } from "@/lib/admin-data";
import { requireAdmin } from "@/lib/dal";

export const metadata: Metadata = { title: "Codes d’accès" };

export default async function CodesPage() {
  await requireAdmin();
  const codes = await getCodes();

  return (
    <>
      <AdminTitle title="Codes" accent="d’accès.">Un code par session de formation. Quand toutes les places sont prises, le code n’accepte plus d’inscription.</AdminTitle>
      <div className="grid gap-4 stagger lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
        <Card>
          <CardTitle>Créer un code d’accès</CardTitle>
          <CodeForm />
        </Card>
        <Card>
          <CardTitle>Codes existants</CardTitle>
          {codes.length === 0 ? (
            <Empty title="Aucun code pour le moment." />
          ) : (
            <ul className="divide-y divide-line">
              {codes.map((c) => (
                <li key={c.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2.5 text-lg font-bold tracking-wide tnum">
                        {c.code}
                        <Badge tone={c.is_active ? (c.seats_used >= c.seats ? "accent" : "ok") : "no"}>{!c.is_active ? "Inactif" : c.seats_used >= c.seats ? "Complet" : "Actif"}</Badge>
                      </p>
                      <p className="mt-0.5 text-sm text-muted">{c.session_name}</p>
                    </div>
                    <CodeToggle id={c.id} active={c.is_active} />
                  </div>
                  <Progress value={(c.seats_used / c.seats) * 100} tone="brand" className="mt-3" />
                  <p className="mt-1.5 text-[13px] text-muted tnum">{c.seats_used} inscrit{c.seats_used > 1 ? "s" : ""} sur {c.seats} places</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
