import "server-only";
import { isLastDayOfMonth, minutesNowWAT, todayWAT, weekdayOf } from "@/lib/dates";
import { pushToUsers } from "@/lib/push";
import { createAdminClient } from "@/lib/supabase/admin";

// Envoi des messages collectifs. Code serveur uniquement (rôle service) :
// l'appelant doit avoir vérifié ses droits AVANT (requireAdmin ou secret du cron).

const TITLE = "TRANSFORMATION 360";

type Recipient = { id: string; reminder_morning: string | null; reminder_evening: string | null };

async function activeParticipants(targetCodeId: string | null): Promise<Recipient[]> {
  let query = createAdminClient()
    .from("profiles")
    .select("id, reminder_morning, reminder_evening")
    .eq("role", "participant")
    .eq("status", "active");
  if (targetCodeId) query = query.eq("access_code_id", targetCodeId);
  const { data } = await query;
  return (data ?? []) as Recipient[];
}

/** Message immédiat à tous les participants actifs, ou à une seule session. */
export async function broadcast(message: string, targetCodeId: string | null, sentBy: string) {
  const people = await activeParticipants(targetCodeId);
  const delivered = await pushToUsers(people.map((p) => p.id), { title: TITLE, body: message, url: "/aujourdhui" });
  await createAdminClient().from("message_logs").insert({
    kind: "broadcast", sent_by: sentBy, target: targetCodeId, message, recipients: people.length, delivered,
  });
  return { recipients: people.length, delivered };
}

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const WINDOW = 120; // on n'envoie plus un rappel en retard de plus de deux heures

/**
 * Passe exécutée toutes les 15 minutes par le planificateur. Chaque participant
 * reçoit chaque rappel au plus une fois par jour (table reminder_deliveries),
 * à son heure personnelle s'il en a choisi une, sinon à l'heure collective.
 */
export async function runScheduledReminders() {
  const admin = createAdminClient();
  const today = todayWAT();
  const now = minutesNowWAT();

  const { data: reminders } = await admin.from("reminders").select("*").eq("is_active", true);
  const summary: Array<{ reminder: string; sent: number; delivered: number }> = [];

  for (const r of reminders ?? []) {
    const dueToday =
      r.moment === "morning" || r.moment === "evening" ||
      (r.moment === "sunday" && weekdayOf(today) === 0) ||
      (r.moment === "month_end" && isLastDayOfMonth(today)) ||
      (r.moment === "once" && r.once_date === today);
    if (!dueToday || r.channel === "whatsapp") continue; // WhatsApp : canal prévu, pas encore branché

    const people = await activeParticipants(r.target_code_id);
    const due = people.filter((p) => {
      const personal = r.moment === "morning" ? p.reminder_morning : r.moment === "evening" ? p.reminder_evening : null;
      const at = toMinutes(personal ?? r.send_time);
      return now >= at && now < at + WINDOW;
    });
    if (due.length === 0) continue;

    const { data: already } = await admin
      .from("reminder_deliveries").select("user_id").eq("reminder_id", r.id).eq("sent_on", today);
    const done = new Set((already ?? []).map((d) => d.user_id));
    const targets = due.filter((p) => !done.has(p.id));
    if (targets.length === 0) continue;

    // On note l'envoi AVANT d'envoyer : deux passes simultanées ne doublonnent pas.
    const { error } = await admin
      .from("reminder_deliveries")
      .upsert(targets.map((p) => ({ reminder_id: r.id, user_id: p.id, sent_on: today })), { ignoreDuplicates: true });
    if (error) continue;

    const delivered = await pushToUsers(targets.map((p) => p.id), {
      title: TITLE, body: r.message, url: r.moment === "sunday" || r.moment === "month_end" ? "/planification" : "/aujourdhui", tag: r.id,
    });
    await admin.from("message_logs").insert({
      kind: "scheduled", reminder_id: r.id, target: r.target_code_id, message: r.message, recipients: targets.length, delivered,
    });
    summary.push({ reminder: r.id, sent: targets.length, delivered });
  }
  return summary;
}
