import type { Metadata } from "next";
import { BroadcastForm, ReminderButtons, ReminderForm } from "@/components/admin/actions";
import { AdminTitle } from "@/components/admin/title";
import { Badge, Card, CardTitle, Empty } from "@/components/ui";
import { getCodes } from "@/lib/admin-data";
import { requireAdmin } from "@/lib/dal";
import { dateOfTimestamp, formatMedium, formatShort } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Rappels" };

const MOMENT: Record<string, string> = { morning: "Chaque matin", evening: "Chaque soir", sunday: "Chaque dimanche", month_end: "Dernier jour du mois", once: "Une seule fois" };
const CHANNEL: Record<string, string> = { push: "Notification", whatsapp: "WhatsApp", both: "Notification et WhatsApp" };
const KIND: Record<string, string> = { scheduled: "Rappel programmé", broadcast: "Message immédiat", nudge: "Relance" };
const hour = (t: string) => `${Number(t.slice(0, 2))} h ${t.slice(3, 5)}`;

export default async function RemindersPage() {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: reminders }, { data: logs }, codes] = await Promise.all([
    supabase.from("reminders").select("*").order("send_time"),
    supabase.from("message_logs").select("id, kind, message, recipients, delivered, created_at").order("created_at", { ascending: false }).limit(12),
    getCodes(),
  ]);
  const options = codes.map((c) => ({ id: c.id, label: `${c.code} — ${c.session_name}` }));
  const codeName = new Map(codes.map((c) => [c.id, c.code]));

  return (
    <>
      <AdminTitle title="Rappels" accent="et messages.">Les rappels partent en notification sur le téléphone des participants. Chacun peut ajuster ses heures du matin et du soir dans son profil.</AdminTitle>
      <div className="grid gap-4 stagger lg:grid-cols-2 lg:items-start">
        <Card className="lg:col-span-2">
          <CardTitle>Rappels programmés</CardTitle>
          {(reminders ?? []).length === 0 ? (
            <Empty title="Aucun rappel programmé." />
          ) : (
            <ul className="divide-y divide-line">
              {(reminders ?? []).map((r) => (
                <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="flex flex-wrap items-center gap-2.5 font-semibold text-navy">
                      {MOMENT[r.moment]} à {hour(r.send_time)}
                      {r.moment === "once" && r.once_date && <span className="font-normal text-muted">· {formatShort(r.once_date)}</span>}
                      <Badge tone={r.is_active ? "ok" : "no"}>{r.is_active ? "Actif" : "Inactif"}</Badge>
                    </p>
                    <p className="text-xs text-muted">{CHANNEL[r.channel]} · {r.target_code_id ? codeName.get(r.target_code_id) ?? "une session" : "tous les participants"}</p>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink/80">{r.message}</p>
                  </div>
                  <ReminderButtons id={r.id} active={r.is_active} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardTitle>Nouveau rappel</CardTitle>
          <ReminderForm codes={options} />
        </Card>

        <div className="space-y-4">
          <Card>
            <CardTitle>Message immédiat</CardTitle>
            <BroadcastForm codes={options} />
          </Card>
          <Card tone="flat">
            <CardTitle>Derniers envois</CardTitle>
            {(logs ?? []).length === 0 ? (
              <p className="text-sm text-muted">Aucun envoi pour le moment.</p>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {(logs ?? []).map((l) => (
                  <li key={l.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="flex justify-between gap-3 text-xs text-muted">
                      <span>{KIND[l.kind]} · {formatMedium(dateOfTimestamp(l.created_at))}</span>
                      <span className="tnum">{l.delivered}/{l.recipients} atteints</span>
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-ink/80">{l.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
