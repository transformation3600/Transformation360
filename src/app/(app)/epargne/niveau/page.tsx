import type { Metadata } from "next";
import { ChooseLevelButton } from "@/components/app/savings";
import { Page, PageHeader } from "@/components/app/shell";
import { Card, Notice } from "@/components/ui";
import { FREQUENCY_LABEL, LEVELS, UNIT, annualTotal, canChangeLevel, currentLevel, toSegments } from "@/lib/challenge";
import { requireParticipant } from "@/lib/dal";
import { getChallenge } from "@/lib/data";
import { YEAR_END, todayWAT } from "@/lib/dates";
import { fcfa } from "@/lib/format";
import type { Frequency } from "@/lib/types";

export const metadata: Metadata = { title: "Choisir mon niveau" };

export default async function LevelPage() {
  await requireParticipant();
  const { enrollments } = await getChallenge();
  const today = todayWAT();
  const level = currentLevel(toSegments(enrollments));
  const allowed = today <= YEAR_END && canChangeLevel(enrollments, today);

  return (
    <Page>
      <PageHeader back={level ? "/epargne" : "/aujourdhui"} eyebrow="Challenge Épargne 2027" title="Choisis" accent="ton niveau.">
        <p>Mieux vaut un petit niveau tenu toute l’année qu’un grand niveau abandonné en mars.</p>
      </PageHeader>

      <div className="space-y-4 stagger">
        {level && !allowed && <Notice tone="accent">Tu as déjà changé de niveau ce mois-ci. Tu pourras le refaire le mois prochain. Ton épargne déjà réalisée reste acquise.</Notice>}
        {level && allowed && <Notice>Tu peux changer de niveau une fois par mois. Ton épargne déjà réalisée reste acquise, et les prochaines échéances suivront le nouveau niveau.</Notice>}

        {(Object.keys(LEVELS) as Frequency[]).map((f) => (
          <Card key={f}>
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-4">
              <h2 className="text-[17px] font-semibold tracking-tight text-navy">{FREQUENCY_LABEL[f]}</h2>
              <p className="text-xs text-muted">+ le même montant chaque {UNIT[f]}</p>
            </div>
            <ul className="divide-y divide-line">
              {LEVELS[f].map((base) => (
                <li key={base} className="flex items-center justify-between gap-3 py-4 last:pb-0">
                  <div>
                    <p className="text-lg font-bold tracking-tight tnum">
                      {fcfa(base)} <span className="text-sm font-medium text-muted">par {UNIT[f]}</span>
                    </p>
                    <p className="text-[13px] text-muted tnum">Total sur l’année : {fcfa(annualTotal(f, base))}</p>
                  </div>
                  <ChooseLevelButton frequency={f} base={base} current={level?.frequency === f && level.base_amount === base} disabled={!allowed} />
                </li>
              ))}
            </ul>
          </Card>
        ))}

        <Notice tone="accent">
          Les niveaux quotidiens deviennent exigeants en fin d’année : à 100 F par jour, le mois de décembre dépasse un million de francs. Les jours difficiles, l’option <strong className="font-semibold">Libre</strong> te permet d’épargner ce que tu peux.
        </Notice>
      </div>
    </Page>
  );
}
