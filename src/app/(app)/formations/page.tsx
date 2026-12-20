/* eslint-disable @next/next/no-img-element -- miniatures servies par YouTube, ou relayées par le serveur pour un compte non activé */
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
    const [first, ...rest] = teasers;
    return (
      <Page>
        <PageHeader eyebrow={teasers.length > 1 ? `${teasers.length} formations` : "Apprendre un peu chaque semaine"} title="Formations" accent="vidéo." />
        <LearningNav active="video" />
        {!first ? (
          <Empty title="Les formations arrivent.">L’équipe TRANSFORMATION 360 publiera ici ses vidéos. Reviens bientôt.</Empty>
        ) : (
          <div className="space-y-5 stagger">
            <LinkButton href="/activation" variant="accent" block>
              <LockKeyhole className="size-4" aria-hidden="true" />
              Activer mon compte pour regarder
            </LinkButton>
            {/* Tout est visible, rien n’est ouvert : ni lien, ni identifiant de vidéo. */}
            <div className="space-y-8 opacity-60 grayscale" aria-disabled="true">
              <div className="overflow-hidden rounded-[28px] bg-navy text-white">
                <span className="relative block aspect-video overflow-hidden">
                  <img src={`/api/formations/${first.id}/vignette`} alt="" className="size-full object-cover" />
                  <span className="absolute inset-0 bg-linear-to-t from-navy via-navy/10 to-transparent" />
                  <span className="absolute left-1/2 top-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-navy shadow-lg">
                    <LockKeyhole className="size-7" aria-hidden="true" />
                  </span>
                </span>
                <span className="block p-5 pt-3 sm:p-6 sm:pt-3">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">Dernière formation · {count(first.videos)}</span>
                  <span className="mt-2 block font-serif text-[28px] leading-[1.08]">{first.title}</span>
                  {first.description && <span className="mt-2 line-clamp-2 block text-sm leading-relaxed text-white/70">{first.description}</span>}
                </span>
              </div>

              {rest.length > 0 && (
                <ul className="divide-y divide-line/70 overflow-hidden rounded-[22px] bg-surface ring-1 ring-inset ring-line/80">
                  {rest.map((t) => (
                    <li key={t.id} className="flex items-center gap-3.5 p-3">
                      <span className="relative block aspect-video w-[116px] shrink-0 overflow-hidden rounded-2xl bg-paper">
                        <img src={`/api/formations/${t.id}/vignette`} alt="" loading="lazy" className="size-full object-cover" />
                        <span className="absolute bottom-1.5 left-1.5 grid size-7 place-items-center rounded-full bg-navy/85 text-white">
                          <LockKeyhole className="size-3.5" aria-hidden="true" />
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-[15px] font-semibold leading-snug text-navy">{t.title}</span>
                        <span className="mt-1 block text-xs text-muted">{count(t.videos)} · {formatMedium(dateOfTimestamp(t.created_at))}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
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
