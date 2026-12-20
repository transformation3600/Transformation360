import { ChevronRight, LockKeyhole } from "lucide-react";
import type { Metadata } from "next";
import { BookCover } from "@/components/app/book-cover";
import { LearningNav, Page, PageHeader } from "@/components/app/shell";
import { Card, Empty, LinkButton, buttonClass } from "@/components/ui";
import { isPending, requireMember } from "@/lib/dal";
import { getBookTeasers, getBooks } from "@/lib/data";
import { cx } from "@/lib/format";

export const metadata: Metadata = { title: "Livres" };

function formatFileSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} Mo` : `${Math.ceil(bytes / 1024)} Ko`;
}

export default async function BooksPage() {
  const { profile } = await requireMember();
  // Compte non activé : la bibliothèque se consulte, les livres restent fermés.
  const pending = isPending(profile);
  const books = pending ? await getBookTeasers() : await getBooks();

  return (
    <Page>
      <PageHeader eyebrow={`${books.length} livre${books.length === 1 ? "" : "s"}`} title="La bibliothèque" accent="TRANSFORMATION 360." />
      <LearningNav active="library" />
      {books.length === 0 ? (
        <Empty title="Les livres arrivent.">L’équipe publiera ici les PDF à lire sur la plateforme. Reviens bientôt.</Empty>
      ) : (
        <ul className="space-y-3 stagger">
          {pending && (
            <li>
              <LinkButton href="/activation" variant="accent" block>
                <LockKeyhole className="size-4" aria-hidden="true" />
                Activer mon compte pour lire
              </LinkButton>
            </li>
          )}
          {books.map((book) => (
            <li key={book.id}>
              <Card className={cx("flex items-start gap-4", pending && "opacity-60 grayscale")} aria-disabled={pending || undefined}>
                <BookCover bookId={book.id} title={book.title} hasCover={Boolean(book.cover_object_key)} className="w-20 shrink-0" />
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold leading-snug text-navy">{book.title}</h2>
                  <p className="mt-1 text-xs text-muted">PDF · {formatFileSize(book.file_size)}</p>
                  {book.description && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">{book.description}</p>}
                  {pending ? (
                    <span className={cx(buttonClass({ size: "sm", variant: "soft" }), "mt-4 cursor-not-allowed")}>
                      <LockKeyhole className="size-4" aria-hidden="true" />
                      Lecture verrouillée
                    </span>
                  ) : (
                    <LinkButton href={`/livres/${book.id}`} size="sm" variant="primary" className="mt-4">
                      Ouvrir le livre
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </LinkButton>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
