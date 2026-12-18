/* eslint-disable @next/next/no-img-element -- miniatures servies par YouTube */
import type { Metadata } from "next";
import { TrainingButtons } from "@/components/admin/actions";
import { TrainingForm, TrainingVideos } from "@/components/admin/trainings";
import { AdminTitle } from "@/components/admin/title";
import { Badge, Card, CardTitle, Empty } from "@/components/ui";
import { requireAdmin } from "@/lib/dal";
import { getTrainings } from "@/lib/data";
import { dateOfTimestamp, formatMedium } from "@/lib/dates";
import { youtubeThumb } from "@/lib/youtube";

export const metadata: Metadata = { title: "Formations" };

export default async function AdminTrainingsPage() {
  await requireAdmin();
  const trainings = await getTrainings();

  return (
    <>
      <AdminTitle title="Formations" accent="vidéo.">Une formation regroupe une ou plusieurs vidéos YouTube, que les participants regardent dans l’ordre depuis la plateforme.</AdminTitle>
      <div className="grid gap-4 stagger lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
        <Card>
          <CardTitle>Ajouter une formation</CardTitle>
          <TrainingForm />
        </Card>
        <Card>
          <CardTitle>Formations en ligne</CardTitle>
          {trainings.length === 0 ? (
            <Empty title="Aucune formation pour le moment.">Ajoute la première avec le formulaire.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {trainings.map((t) => (
                <li key={t.id} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                  {t.videos[0] && <img src={youtubeThumb(t.videos[0].youtube_id)} alt="" width={128} height={72} loading="lazy" className="aspect-video w-24 shrink-0 self-start rounded-xl bg-paper object-cover sm:w-32" />}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug text-navy">{t.title}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <Badge tone={t.is_published ? "ok" : "mute"}>{t.is_published ? "Publiée" : "Brouillon"}</Badge>
                      <Badge>{t.videos.length} vidéo{t.videos.length > 1 ? "s" : ""}</Badge>
                      Ajoutée le {formatMedium(dateOfTimestamp(t.created_at)).toLowerCase()}
                    </p>
                    {t.description && <p className="mt-2 line-clamp-2 text-sm text-muted">{t.description}</p>}
                    <div className="mt-3">
                      <TrainingButtons id={t.id} title={t.title} published={t.is_published} />
                    </div>
                    <TrainingVideos trainingId={t.id} videos={t.videos} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
