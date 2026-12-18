import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookReader } from "@/components/app/book-reader";
import { Page, PageHeader } from "@/components/app/shell";
import { requireParticipant } from "@/lib/dal";
import { getBook } from "@/lib/data";

export const metadata: Metadata = { title: "Lire un livre" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function BookReaderPage({ params }: { params: Promise<{ id: string }> }) {
  const [, { id }] = await Promise.all([requireParticipant(), params]);
  const book = UUID.test(id) ? await getBook(id) : null;
  if (!book || !book.is_published) notFound();

  return (
    <Page className="lg:max-w-5xl">
      <PageHeader back="/livres" eyebrow="Bibliothèque · lecture en ligne" title={book.title} />
      <div className="space-y-4 animate-rise">
        {book.description && (
          <p className="whitespace-pre-line rounded-[22px] bg-surface p-5 text-[15px] leading-relaxed text-ink/85 ring-1 ring-inset ring-line/80">
            {book.description}
          </p>
        )}
        <BookReader src={`/api/books/${book.id}/file`} title={book.title} />
        <p className="px-1 text-xs leading-relaxed text-muted">Le livre s’ouvre ici dans la plateforme. Une connexion internet est nécessaire pour lire le PDF.</p>
      </div>
    </Page>
  );
}
