/* eslint-disable @next/next/no-img-element -- miniatures servies par YouTube */
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Page, PageHeader } from "@/components/app/shell";
import { requireParticipant } from "@/lib/dal";
import { getTraining } from "@/lib/data";
import { dateOfTimestamp, formatMedium } from "@/lib/dates";
import { youtubeEmbed, youtubeThumb } from "@/lib/youtube";

export const metadata: Metadata = { title: "Formation" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STEP = "inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-control border border-line bg-surface px-4 text-sm font-semibold text-navy transition-colors hover:bg-paper/60";

export default async function TrainingPage({ params, searchParams }: PageProps<"/formations/[id]">) {
  const [, { id }, query] = await Promise.all([requireParticipant(), params, searchParams]);
  const training = UUID.test(id) ? await getTraining(id) : null;
  if (!training || training.videos.length === 0) notFound();

  // ?video=2 ouvre la deuxième vidéo ; toute autre valeur revient à la première.
  const asked = typeof query.video === "string" && /^\d{1,3}$/.test(query.video) ? Number(query.video) : 1;
  const total = training.videos.length;
  const number = asked >= 1 && asked <= total ? asked : 1;
  const video = training.videos[number - 1];
  const several = total > 1;
  const link = (n: number) => (n === 1 ? `/formations/${training.id}` : `/formations/${training.id}?video=${n}`);

  return (
    <Page>
      <PageHeader
        back="/formations"
        eyebrow={`Formation · ${several ? `${total} vidéos` : formatMedium(dateOfTimestamp(training.created_at)).toLowerCase()}`}
        title={training.title}
      />
      <div className="animate-rise space-y-5">
        {/* Le lecteur reste sur la plateforme ; la vidéo vient de YouTube sans cookie de suivi. */}
        <div className="overflow-hidden rounded-[24px] bg-night shadow-[0_24px_48px_-28px_rgb(10_47_110/0.7)]">
          <iframe
            key={video.id}
            src={youtubeEmbed(video.youtube_id)}
            title={video.title}
            className="block aspect-video w-full"
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            loading="lazy"
          />
        </div>

        {several && (
          <>
            <div>
              <p className="text-[13px] font-medium text-muted">Vidéo {number} sur {total}</p>
              <h2 className="mt-0.5 text-xl font-semibold leading-snug tracking-tight text-navy">{video.title}</h2>
            </div>
            <nav aria-label="Vidéo précédente ou suivante" className="flex gap-2">
              {number > 1 && (
                <Link href={link(number - 1)} scroll={false} className={STEP}>
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  Précédente
                </Link>
              )}
              {number < total && (
                <Link href={link(number + 1)} scroll={false} className={`${STEP} border-transparent bg-brand text-white hover:bg-brand/90`}>
                  Vidéo suivante
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Link>
              )}
            </nav>
          </>
        )}

        {training.description && (
          <p className="whitespace-pre-line rounded-[22px] bg-surface p-5 text-[15px] leading-relaxed text-ink/85 ring-1 ring-inset ring-line/80">{training.description}</p>
        )}

        {several && (
          <section aria-labelledby="videos-title">
            <h2 id="videos-title" className="mb-3 px-1 text-sm font-semibold text-navy">Toutes les vidéos de la formation</h2>
            <ol className="divide-y divide-line/70 overflow-hidden rounded-[22px] bg-surface ring-1 ring-inset ring-line/80">
              {training.videos.map((item, index) => {
                const current = index + 1 === number;
                return (
                  <li key={item.id}>
                    <Link
                      href={link(index + 1)}
                      scroll={false}
                      aria-current={current ? "true" : undefined}
                      className={`flex items-center gap-3.5 p-3 transition-colors ${current ? "bg-brand/8" : "hover:bg-paper/60"}`}
                    >
                      <span className="relative block aspect-video w-[104px] shrink-0 overflow-hidden rounded-2xl bg-paper">
                        <img src={youtubeThumb(item.youtube_id)} alt="" loading="lazy" className="size-full object-cover" />
                        {current && (
                          <span className="absolute inset-0 grid place-items-center bg-navy/55 text-white">
                            <Play className="size-5 fill-current" aria-hidden="true" />
                          </span>
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block text-xs font-medium ${current ? "text-brand" : "text-muted"}`}>{current ? "En cours de lecture" : `Vidéo ${index + 1}`}</span>
                        <span className="mt-0.5 line-clamp-2 block text-[15px] font-semibold leading-snug text-navy">{item.title}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        <p className="px-1 text-xs leading-relaxed text-faint">La vidéo a besoin d’une connexion internet. Sur une connexion lente, baisse la qualité avec la roue dentée du lecteur.</p>
      </div>
    </Page>
  );
}
