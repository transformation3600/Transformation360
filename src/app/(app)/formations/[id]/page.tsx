import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Page, PageHeader } from "@/components/app/shell";
import { requireParticipant } from "@/lib/dal";
import { getTraining } from "@/lib/data";
import { dateOfTimestamp, formatMedium } from "@/lib/dates";
import { youtubeEmbed } from "@/lib/youtube";

export const metadata: Metadata = { title: "Formation" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function TrainingPage({ params }: PageProps<"/formations/[id]">) {
  const [, { id }] = await Promise.all([requireParticipant(), params]);
  const training = UUID.test(id) ? await getTraining(id) : null;
  if (!training) notFound();

  return (
    <Page>
      <PageHeader back="/formations" eyebrow={`Formation · ${formatMedium(dateOfTimestamp(training.created_at)).toLowerCase()}`} title={training.title} />
      <div className="animate-rise space-y-5">
        {/* Le lecteur reste sur la plateforme ; la vidéo vient de YouTube sans cookie de suivi. */}
        <div className="overflow-hidden rounded-[24px] bg-night shadow-[0_24px_48px_-28px_rgb(10_47_110/0.7)]">
          <iframe
            src={youtubeEmbed(training.youtube_id)}
            title={training.title}
            className="block aspect-video w-full"
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            loading="lazy"
          />
        </div>
        {training.description && (
          <p className="whitespace-pre-line rounded-[22px] bg-surface p-5 text-[15px] leading-relaxed text-ink/85 ring-1 ring-inset ring-line/80">{training.description}</p>
        )}
        <p className="px-1 text-xs leading-relaxed text-faint">La vidéo a besoin d’une connexion internet. Sur une connexion lente, baisse la qualité avec la roue dentée du lecteur.</p>
      </div>
    </Page>
  );
}
