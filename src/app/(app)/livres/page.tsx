import { BookOpen, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import { Page, PageHeader } from "@/components/app/shell";
import { Card, Empty, LinkButton } from "@/components/ui";
import { requireParticipant } from "@/lib/dal";
import { getBooks } from "@/lib/data";

export const metadata: Metadata = { title: "Livres" };

function formatFileSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} Mo` : `${Math.ceil(bytes / 1024)} Ko`;
}

export default async function BooksPage() {
  await requireParticipant();
  const books = await getBooks();

  return (
    <Page>
      <PageHeader eyebrow={`${books.length} livre${books.length === 1 ? "" : "s"}`} title="La bibliothèque" accent="TRANSFORMATION 360." />
      {books.length === 0 ? (
        <Empty title="Les livres arrivent.">L’équipe publiera ici les PDF à télécharger. Reviens bientôt.</Empty>
      ) : (
        <ul className="space-y-3 stagger">
          {books.map((book) => (
            <li key={book.id}>
              <Card className="flex items-start gap-4">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand">
                  <BookOpen className="size-6" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold leading-snug text-navy">{book.title}</h2>
                  <p className="mt-1 text-xs text-muted">PDF · {formatFileSize(book.file_size)}</p>
                  {book.description && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">{book.description}</p>}
                  <LinkButton href={`/livres/${book.id}`} size="sm" variant="primary" className="mt-4">
                    Ouvrir le livre
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </LinkButton>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
