import { NudgeButton } from "@/components/admin/actions";
import { AdminTitle } from "@/components/admin/title";
import { Card, CardTitle, Empty, Stat } from "@/components/ui";
import { getParticipants } from "@/lib/admin-data";
import { requireAdmin } from "@/lib/dal";
import { addDays, dateOfTimestamp, diffDays, seenLabel, todayWAT } from "@/lib/dates";
import { fcfa } from "@/lib/format";

export default async function AdminHome() {
  const { profile } = await requireAdmin();
  const people = await getParticipants();
  const today = todayWAT();
  const active = people.filter((p) => p.status === "active");
  const weekAgo = addDays(today, -6);
  const seenToday = active.filter((p) => p.last_seen_at && dateOfTimestamp(p.last_seen_at) === today).length;

  // À relancer : régularité sous 50 %, ou pas de connexion depuis trois jours.
  const toNudge = active
    .filter((p) => p.sheets_pct < 50 || p.savings_pct < 50 || !p.last_seen_at || diffDays(today, dateOfTimestamp(p.last_seen_at)) >= 3)
    .sort((a, b) => a.score - b.score)
    .slice(0, 30);

  return (
    <>
      <AdminTitle title={`Bonjour ${profile.first_name}.`} accent="Voici le groupe.">L’essentiel du jour, et les participants qui ont besoin d’un coup de pouce.</AdminTitle>
      <div className="space-y-4 stagger">
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <Stat tone="brand" label="Participants actifs" value={active.length} />
          <Stat label="Nouveaux cette semaine" value={people.filter((p) => dateOfTimestamp(p.created_at) >= weekAgo).length} />
          <Stat label="Actifs aujourd’hui" value={`${seenToday} sur ${active.length}`} />
          <Stat label="Épargne cumulée déclarée" value={fcfa(people.reduce((s, p) => s + p.savings_total, 0))} />
        </div>

        <Card>
          <CardTitle>À relancer</CardTitle>
          {toNudge.length === 0 ? (
            <Empty title="Personne à relancer.">Tout le groupe est régulier et s’est connecté récemment.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {toNudge.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{p.first_name} {p.last_name}</p>
                    <p className="text-[13px] text-muted tnum">Fiches {p.sheets_pct} % · Épargne {p.savings_pct} % · {seenLabel(p.last_seen_at)}</p>
                  </div>
                  <NudgeButton id={p.id} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
