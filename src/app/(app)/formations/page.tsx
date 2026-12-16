/* eslint-disable @next/next/no-img-element -- miniatures servies par YouTube */
import { ChevronRight, Play } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BookCover } from "@/components/app/book-cover";
import { Page, PageHeader, Section } from "@/components/app/shell";
import { Card, Empty, LinkButton } from "@/components/ui";
import { requireParticipant } from "@/lib/dal";
import { getBooks, getTrainings } from "@/lib/data";
import { dateOfTimestamp, formatMedium } from "@/lib/dates";
import { youtubeThumb } from "@/lib/youtube";

export const metadata: Metadata = { title: "Formations" };

export default async function TrainingsPage() {
  await requireParticipant();
  const [trainings, books] = await Promise.all([getTrainings(), getBooks()]);
  const [latest, ...others] = trainings;

  return (
    <Page>
      <PageHeader eyebrow={trainings.length > 1 ? `${trainings.length} vidéos` : "Apprendre un peu chaque semaine"} title="Formations" accent="vidéo." />
      <div className="space-y-8 stagger">
        <section className="space-y-4">
          <h2 className="text-[19px] font-bold tracking-[-0.01em] text-navy lg:hidden">Formation vidéo</h2>
          {!latest ? (
            <Empty title="Les formations arrivent.">L’équipe TRANSFORMATION 360 publiera ici ses vidéos. Reviens bientôt.</Empty>
          ) : (
            <div className="space-y-8">
              <Link href={`/formations/${latest.id}`} className="group block overflow-hidden rounded-[28px] bg-navy text-white shadow-[0_24px_48px_-28px_rgb(10_47_110/0.7)]">
                <span className="relative block aspect-video overflow-hidden">
                  <img src={youtubeThumb(latest.youtube_id)} alt="" className="size-full object-cover transition-transform duration-500 ease-expo group-hover:scale-[1.03]" />
                  <span className="absolute inset-0 bg-linear-to-t from-navy via-navy/10 to-transparent" />
                  <span className="absolute left-1/2 top-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-accent text-accent-ink shadow-lg transition-transform duration-300 ease-expo group-hover:scale-110 group-active:scale-95">
                    <Play className="ml-0.5 size-7 fill-current" aria-hidden="true" />
                  </span>
                </span>
                <span className="block p-5 pt-3 sm:p-6 sm:pt-3">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">Dernière formation</span>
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
                          <img src={youtubeThumb(t.youtube_id)} alt="" loading="lazy" className="size-full object-cover" />
                          <span className="absolute bottom-1.5 left-1.5 grid size-7 place-items-center rounded-full bg-navy/85 text-white">
                            <Play className="ml-px size-3.5 fill-current" aria-hidden="true" />
                          </span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 text-[15px] font-semibold leading-snug text-navy">{t.title}</span>
                          <span className="mt-1 block text-xs text-muted">{formatMedium(dateOfTimestamp(t.created_at))}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>

        <Section title="Bibliothèque" total={books.length} className="lg:hidden">
          {books.length === 0 ? (
            <Empty title="La bibliothèque arrive.">L’équipe publiera ici les livres à lire sur la plateforme.</Empty>
          ) : (
            <ul className="space-y-3">
              {books.map((book) => (
                <li key={book.id}>
                  <Card className="flex items-start gap-4">
                    <BookCover bookId={book.id} title={book.title} hasCover={Boolean(book.cover_object_key)} className="w-20 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold leading-snug text-navy">{book.title}</h3>
                      <p className="mt-1 text-xs text-muted">PDF</p>
                      {book.description && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">{book.description}</p>}
                      <LinkButton href={`/livres/${book.id}`} size="sm" variant="primary" className="mt-4">
                        Lire le livre
                        <ChevronRight className="size-4" aria-hidden="true" />
                      </LinkButton>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </Page>
  );
}
