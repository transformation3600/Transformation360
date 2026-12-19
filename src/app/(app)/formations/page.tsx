/* eslint-disable @next/next/no-img-element -- miniatures servies par YouTube */
import { LockKeyhole, Play } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { LearningNav, Page, PageHeader } from "@/components/app/shell";
import { Empty, LinkButton } from "@/components/ui";
import { isPending, requireMember } from "@/lib/dal";
import { getTrainingTeasers, getTrainings } from "@/lib/data";
import { dateOfTimestamp, formatMedium } from "@/lib/dates";
import { youtubeThumb } from "@/lib/youtube";

export const metadata: Metadata = { title: "Formations" };

export default async function TrainingsPage() {
  const { profile } = await requireMember();
  const count = (n: number) => `${n} vidéo${n > 1 ? "s" : ""}`;

  // Compte non activé : le programme se consulte, les vidéos restent fermées.
  if (isPending(profile)) {
    const teasers = await getTrainingTeasers();
    return (
      <Page>
        <PageHeader eyebrow={teasers.length > 1 ? `${teasers.length} formations` : "Apprendre un peu chaque semaine"} title="Formations" accent="vidéo." />
        <LearningNav active="video" />
        {teasers.length === 0 ? (
          <Empty title="Les formations arrivent.">L’équipe TRANSFORMATION 360 publiera ici ses vidéos. Reviens bientôt.</Empty>
        ) : (
          <div className="space-y-4 stagger">
            <ul className="divide-y divide-line/70 overflow-hidden rounded-[22px] bg-surface ring-1 ring-inset ring-line/80">
              {teasers.map((t) => (
                <li key={t.id} className="flex items-start gap-3.5 p-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-paper text-muted">
                    <LockKeyhole className="size-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold leading-snug text-navy">{t.title}</span>
                    <span className="mt-1 block text-xs text-muted">{count(t.videos)} · {formatMedium(dateOfTimestamp(t.created_at))}</span>
                    {t.description && <span className="mt-2 line-clamp-2 block text-sm leading-relaxed text-muted">{t.description}</span>}
                  </span>
                </li>
              ))}
            </ul>
            <LinkButton href="/activation" variant="accent" block>
              Activer mon compte pour regarder
            </LinkButton>
          </div>
        )}
      </Page>
    );
  }

  // Une formation sans vidéo n’a rien à montrer.
  const trainings = (await getTrainings()).filter((t) => t.videos.length > 0);
  const [latest, ...others] = trainings;

  return (
    <Page>
      <PageHeader eyebrow={trainings.length > 1 ? `${trainings.length} formations` : "Apprendre un peu chaque semaine"} title="Formations" accent="vidéo." />
      <LearningNav active="video" />
      <div className="space-y-8 stagger">
        <section className="space-y-4">
          {!latest ? (
            <Empty title="Les formations arrivent.">L’équipe TRANSFORMATION 360 publiera ici ses vidéos. Reviens bientôt.</Empty>
          ) : (
            <div className="space-y-8">
              <Link href={`/formations/${latest.id}`} className="group block overflow-hidden rounded-[28px] bg-navy text-white shadow-[0_24px_48px_-28px_rgb(10_47_110/0.7)]">
                <span className="relative block aspect-video overflow-hidden">
                  <img src={youtubeThumb(latest.videos[0].youtube_id)} alt="" className="size-full object-cover transition-transform duration-500 ease-expo group-hover:scale-[1.03]" />
                  <span className="absolute inset-0 bg-linear-to-t from-navy via-navy/10 to-transparent" />
                  <span className="absolute left-1/2 top-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-accent text-accent-ink shadow-lg transition-transform duration-300 ease-expo group-hover:scale-110 group-active:scale-95">
                    <Play className="ml-0.5 size-7 fill-current" aria-hidden="true" />
                  </span>
                </span>
                <span className="block p-5 pt-3 sm:p-6 sm:pt-3">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">Dernière formation · {count(latest.videos.length)}</span>
                  <span className="mt-2 block font-serif text-[28px] leading-[1.08]">{latest.title}</span>
                  {latest.description && <span className="mt-2 line-clamp-2 block text-sm leading-relaxed text-white/70">{latest.description}</span>}
                </span>
              </Link>

              {others.length > 0 && (
                <ul className="divide-y divide-line/70 overflow-hidden rounded-[22px] bg-surface ring-1 ring-inset ring-line/80">
                  {others.map((t) => (
                    <li key={t.id}>
                      <Link href={`/formations/${t.id}`} className="group flex items-center gap-3.5 p-3 transition-colors hover:bg-paper/60">
                        <span className="relative block aspect-video w-[116px] shrink-0 overflow-hidden rounded-2xl bg-paper">
                          <img src={youtubeThumb(t.videos[0].youtube_id)} alt="" loading="lazy" className="size-full object-cover" />
                          <span className="absolute bottom-1.5 left-1.5 grid size-7 place-items-center rounded-full bg-navy/85 text-white">
                            <Play className="ml-px size-3.5 fill-current" aria-hidden="true" />
                          </span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 text-[15px] font-semibold leading-snug text-navy">{t.title}</span>
                          <span className="mt-1 block text-xs text-muted">{count(t.videos.length)} · {formatMedium(dateOfTimestamp(t.created_at))}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>
    </Page>
  );
}
