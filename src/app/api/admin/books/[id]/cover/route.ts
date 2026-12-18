import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/dal";
import { getBookCoverFile } from "@/lib/r2";
import { strictRateLimit } from "@/lib/security";
import { createClient } from "@/lib/supabase/server";

// Couverture d'un livre pour la bibliothèque de l'espace administration,
// brouillons compris (la route des participants ne sert que les livres publiés).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const missing = () => new NextResponse("Couverture introuvable.", { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await requireAdmin();
  if (!(await strictRateLimit("admin-book-cover", 600, 60, userId))) {
    return new NextResponse("Trop de requêtes. Réessaie dans une minute.", { status: 429, headers: { "Retry-After": "60", "Cache-Control": "no-store" } });
  }

  const { id } = await params;
  if (!UUID.test(id)) return missing();

  const supabase = await createClient();
  const { data: book, error } = await supabase.from("books").select("cover_object_key").eq("id", id).maybeSingle();
  if (error) {
    console.error("Could not authorize admin book cover access.", error);
    return new NextResponse("La couverture est momentanément indisponible.", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (!book?.cover_object_key) return missing();

  try {
    const cover = await getBookCoverFile(id);
    if (!cover.Body) return missing();
    return new Response(cover.Body.transformToWebStream(), {
      headers: {
        // La couverture d'un livre ne change jamais : le navigateur peut la garder.
        "Cache-Control": "private, max-age=86400",
        "Content-Length": String(cover.ContentLength ?? 0),
        "Content-Type": "image/jpeg",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "name" in error && (error.name === "NoSuchKey" || error.name === "NotFound")) return missing();
    console.error("Could not load an admin book cover from Cloudflare R2.", error);
    return new NextResponse("La couverture est momentanément indisponible.", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
