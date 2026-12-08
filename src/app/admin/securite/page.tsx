import type { Metadata } from "next";
import { LiftBanButton } from "@/components/admin/actions";
import { AdminTitle } from "@/components/admin/title";
import { Badge, Card, CardTitle, Empty } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/dal";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Sécurité" };

type Ban = { ip_hash: string; reason: string; offences: number; banned_at: string; banned_until: string };

const WHEN = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Douala" });
const REASON: Record<string, string> = { honeypot: "Champ piège rempli (robot)", turnstile: "Vérification anti-robot refusée", rate: "Trop de tentatives" };

// Page rendue à chaque requête : « maintenant » est lu une fois, hors du rendu.
const isLive = (b: Ban) => Date.parse(b.banned_until) > Date.now();

export default async function SecurityPage() {
  await requireSuperAdmin();
  const { data } = env.supabaseServiceKey ? await createAdminClient().rpc("list_ip_bans") : { data: [] };
  const bans = (data ?? []) as Ban[];
  const active = bans.filter(isLive);

  return (
    <>
      <AdminTitle title="Sécurité" accent="anti-abus.">
        Une connexion qui remplit le champ piège, échoue à la vérification anti-robot ou dépasse les limites est bloquée automatiquement : une heure, puis vingt-quatre heures, puis sept jours en cas de récidive.
      </AdminTitle>
      <div className="grid gap-4 stagger lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:items-start">
        <Card>
          <CardTitle action={<Badge tone={active.length ? "no" : "ok"}>{active.length} en cours</Badge>}>Connexions bloquées</CardTitle>
          {bans.length === 0 ? (
            <Empty title="Aucun blocage.">Aucune connexion n’a été bannie pour le moment.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {bans.map((b) => {
                const live = isLive(b);
                return (
                  <li key={b.ip_hash} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-semibold tnum text-navy">
                        Connexion {b.ip_hash.slice(0, 8)}
                        <Badge tone={live ? "no" : "mute"}>{live ? "Bloquée" : "Terminé"}</Badge>
                      </p>
                      <p className="mt-0.5 text-sm text-muted">
                        {REASON[b.reason.split(":")[0]] ?? b.reason} · {b.offences === 1 ? "1re fois" : `${b.offences}e fois`}
                      </p>
                      <p className="text-xs text-faint">
                        Du {WHEN.format(Date.parse(b.banned_at))} au {WHEN.format(Date.parse(b.banned_until))}
                      </p>
                    </div>
                    {live && <LiftBanButton ipHash={b.ip_hash} />}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card tone="flat">
          <CardTitle>Comment ça marche</CardTitle>
          <ul className="space-y-3 text-sm leading-relaxed text-muted">
            <li><strong className="font-semibold text-ink">Champ piège</strong> : 5 points. Invisible pour une personne, rempli par les robots.</li>
            <li><strong className="font-semibold text-ink">Vérification anti-robot refusée</strong> : 2 points.</li>
            <li><strong className="font-semibold text-ink">Limite de tentatives dépassée</strong> : 1 point par dépassement.</li>
            <li><strong className="font-semibold text-ink">10 points en une heure</strong> : la connexion est bloquée sur tout le site.</li>
            <li>Les adresses ne sont jamais enregistrées en clair : seule une empreinte est conservée.</li>
          </ul>
        </Card>
      </div>
    </>
  );
}
