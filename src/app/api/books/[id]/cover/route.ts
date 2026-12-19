import { NextResponse } from "next/server";
import { isPending, requireMember } from "@/lib/dal";
import { getBookCoverFile } from "@/lib/r2";
import { strictRateLimit } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isMissingCover(error: unknown) {
  return typeof error === "object" && error !== null && "name" in error
    && (error.name === "NoSuchKey" || error.name === "NotFound");
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  // Les couvertures font partie de la vitrine d'un compte non activé ; le
  // fichier du livre, lui, reste réservé aux comptes activés.
  const { userId, profile } = await requireMember();
  if (!(await strictRateLimit("book-cover-ip", 600, 60))) {
    return new NextResponse("Trop de requêtes. Réessaie dans une minute.", {
      status: 429,
      headers: { "Retry-After": "60", "Cache-Control": "no-store" },
    });
  }
  if (!(await strictRateLimit("book-cover-user", 300, 60, userId))) {
    return new NextResponse("Trop de requêtes. Réessaie dans une minute.", {
      status: 429,
      headers: { "Retry-After": "60", "Cache-Control": "no-store" },
    });
  }

  const { id } = await params;
  if (!UUID.test(id)) return new NextResponse("Couverture introuvable.", { status: 404 });

  const supabase = isPending(profile) ? createAdminClient() : await createClient();
  const { data: book, error } = await supabase
    .from("books")
    .select("id, cover_object_key")
    .eq("id", id)
    .eq("is_published", true)
    .maybeSingle();
  if (error) {
    console.error("Could not authorize book cover access.", error);
    return new NextResponse("La couverture est momentanément indisponible.", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (!book) return new NextResponse("Couverture introuvable.", { status: 404 });
  if (!book.cover_object_key) return new NextResponse("Couverture introuvable.", { status: 404 });

  try {
    const cover = await getBookCoverFile(id);
    if (!cover.Body) {
      console.error("Cloudflare R2 returned an empty book cover.", { bookId: id });
      return new NextResponse("Couverture introuvable.", { status: 404 });
    }

    return new Response(cover.Body.transformToWebStream(), {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Length": String(cover.ContentLength ?? 0),
        "Content-Type": "image/jpeg",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (isMissingCover(error)) return new NextResponse("Couverture introuvable.", { status: 404 });
    console.error("Could not load a book cover from Cloudflare R2.", error);
    return new NextResponse("La couverture est momentanément indisponible.", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
