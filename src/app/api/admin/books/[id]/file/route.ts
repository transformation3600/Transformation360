import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/dal";
import { getBookFile } from "@/lib/r2";
import { strictRateLimit } from "@/lib/security";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await requireAdmin();
  if (!(await strictRateLimit("book-cover-source-ip", 60, 60))) {
    return new NextResponse("Trop de requêtes. Réessaie dans une minute.", {
      status: 429,
      headers: { "Retry-After": "60", "Cache-Control": "no-store" },
    });
  }
  if (!(await strictRateLimit("book-cover-source-admin", 30, 60, userId))) {
    return new NextResponse("Trop de requêtes. Réessaie dans une minute.", {
      status: 429,
      headers: { "Retry-After": "60", "Cache-Control": "no-store" },
    });
  }

  const { id } = await params;
  if (!UUID.test(id)) return new NextResponse("Livre introuvable.", { status: 404 });

  const supabase = await createClient();
  const { data: book, error } = await supabase.from("books").select("title, file_size").eq("id", id).maybeSingle();
  if (error) {
    console.error("Could not authorize book source access for cover generation.", error);
    return new NextResponse("Le PDF est momentanément indisponible.", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (!book) return new NextResponse("Livre introuvable.", { status: 404 });

  try {
    const pdf = await getBookFile(id);
    if (!pdf.Body) {
      console.error("Cloudflare R2 returned an empty PDF for cover generation.", { bookId: id });
      return new NextResponse("Le PDF est momentanément indisponible.", {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      });
    }

    return new Response(pdf.Body.transformToWebStream(), {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Length": String(pdf.ContentLength ?? book.file_size),
        "Content-Type": "application/pdf",
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Could not read the PDF to generate a book cover.", error);
    return new NextResponse("Le PDF est momentanément indisponible.", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
