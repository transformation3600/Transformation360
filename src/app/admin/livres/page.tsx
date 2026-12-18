import { FileText } from "lucide-react";
import type { Metadata } from "next";
import { BookControls, BookUploadForm } from "@/components/admin/books";
import { AdminTitle } from "@/components/admin/title";
import { Badge, Card, CardTitle, Empty } from "@/components/ui";
import { requireAdmin } from "@/lib/dal";
import { getBooks } from "@/lib/data";

export const metadata: Metadata = { title: "Livres" };

function formatFileSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} Mo` : `${Math.ceil(bytes / 1024)} Ko`;
}

export default async function AdminBooksPage() {
  await requireAdmin();
  const books = await getBooks();

  return (
    <>
      <AdminTitle title="Livres" accent="à lire.">Dépose un PDF, vérifie sa couverture, puis publie-le pour les participants.</AdminTitle>
      <div className="grid gap-4 stagger lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
        <Card>
          <CardTitle>Ajouter un livre</CardTitle>
          <BookUploadForm />
        </Card>
        <Card>
          <CardTitle>Bibliothèque ({books.length})</CardTitle>
          {books.length === 0 ? (
            <Empty title="Aucun livre pour le moment.">Ajoute un premier PDF pour constituer la bibliothèque.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {books.map((book) => (
                <li key={book.id} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                  {book.cover_object_key ? (
                    // eslint-disable-next-line @next/next/no-img-element -- couverture servie par une route authentifiée
                    <img src={`/api/admin/books/${book.id}/cover`} alt="" width={64} height={85} loading="lazy" className="aspect-[3/4] w-16 shrink-0 self-start rounded-lg bg-brand-50 object-cover ring-1 ring-line" />
                  ) : (
                    <span className="grid aspect-[3/4] w-16 shrink-0 place-items-center self-start rounded-lg bg-brand-50 text-brand ring-1 ring-line">
                      <FileText className="size-5" aria-hidden="true" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug text-navy">{book.title}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <Badge tone={book.is_published ? "ok" : "mute"}>{book.is_published ? "Publié" : "Brouillon"}</Badge>
                      PDF · {formatFileSize(book.file_size)}
                    </p>
                    {book.description && <p className="mt-2 line-clamp-2 text-sm text-muted">{book.description}</p>}
                    <div className="mt-3">
                      <BookControls id={book.id} title={book.title} published={book.is_published} hasCover={Boolean(book.cover_object_key)} />
                    </div>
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
