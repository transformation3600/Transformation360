import type { Metadata } from "next";
import Link from "next/link";
import { RemoveStaffButton, StaffEmailRecoveryForm, StaffForm } from "@/components/admin/actions";
import { AdminTitle } from "@/components/admin/title";
import { Badge, Card, CardTitle } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/dal";
import { dateOfTimestamp, formatMedium } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Équipe" };

export default async function TeamPage() {
  // Réservé au super-administrateur : un administrateur est renvoyé au tableau de bord.
  const me = await requireSuperAdmin();
  const supabase = await createClient();
  const [{ data: staff }, { data: audit }] = await Promise.all([
    supabase.from("profiles").select("id, first_name, last_name, email, role, created_at").in("role", ["admin", "super_admin"]).order("created_at"),
    supabase.from("audit_logs").select("id, action, target, created_at").order("created_at", { ascending: false }).limit(15),
  ]);

  return (
    <>
      <AdminTitle title="Équipe" accent="d’administration.">Seul un super-administrateur peut gérer l’équipe ou récupérer un compte après vérification d’identité.</AdminTitle>
      <div className="grid gap-4 stagger lg:grid-cols-2 lg:items-start">
        <div className="space-y-4">
          <Card>
            <CardTitle>Administrateurs</CardTitle>
            <ul className="divide-y divide-line">
              {(staff ?? []).map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 truncate font-semibold">
                      {s.first_name} {s.last_name}
                      {s.role === "super_admin" && <Badge tone="accent">Super-admin</Badge>}
                    </p>
                    <p className="truncate text-[13px] text-muted">{s.email}</p>
                  </div>
                  {s.id !== me.userId && (
                    <div className="flex flex-wrap justify-end gap-2">
                      <StaffEmailRecoveryForm id={s.id} name={`${s.first_name} ${s.last_name}`} email={s.email} />
                      {s.role === "admin" && <RemoveStaffButton id={s.id} name={`${s.first_name} ${s.last_name}`} />}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Card>
          <Card tone="flat">
            <CardTitle action={<Link href="/admin/journal" className="text-[13px] font-semibold text-brand underline-offset-4 hover:underline">Tout le journal</Link>}>Dernières actions sensibles</CardTitle>
            {(audit ?? []).length === 0 ? (
              <p className="text-sm text-muted">Aucune action enregistrée.</p>
            ) : (
              <ul className="space-y-2 text-[13px]">
                {(audit ?? []).map((a) => (
                  <li key={a.id} className="flex justify-between gap-3">
                    <span className="font-mono text-ink/80">{a.action}</span>
                    <span className="shrink-0 text-muted">{formatMedium(dateOfTimestamp(a.created_at))}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <Card>
          <CardTitle>Ajouter un administrateur</CardTitle>
          <StaffForm />
        </Card>
      </div>
    </>
  );
}
