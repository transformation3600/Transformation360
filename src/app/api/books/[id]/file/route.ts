import { NextResponse, type NextRequest } from "next/server";
import { requireParticipant } from "@/lib/dal";
import { getBookFile } from "@/lib/r2";
import { strictRateLimit } from "@/lib/security";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseRange(value: string | null, size: number) {
  if (!value) return { range: undefined, start: 0, end: size - 1 };
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || (!match[1] && !match[2])) return null;

  const suffixLength = match[1] ? null : Number(match[2]);
  const start = suffixLength === null ? Number(match[1]) : Math.max(0, size - suffixLength);
  const end = match[2] && match[1] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= size || start > end) return null;
  return { range: `bytes=${start}-${end}`, start, end };
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await requireParticipant();
  // Le lecteur charge un livre par morceaux, et une salle de formation partage
  // souvent la même connexion : la limite par adresse reste large.
  if (!(await strictRateLimit("book-read-ip", 600, 60))) {
    return new NextResponse("Trop de requêtes de lecture. Réessaie dans une minute.", {
      status: 429,
      headers: { "Retry-After": "60", "Cache-Control": "no-store" },
    });
  }
  if (!(await strictRateLimit("book-read-user", 120, 60, userId))) {
    return new NextResponse("Trop de requêtes de lecture. Réessaie dans une minute.", {
      status: 429,
      headers: { "Retry-After": "60", "Cache-Control": "no-store" },
    });
  }

  const { id } = await params;
  if (!UUID.test(id)) return new NextResponse("Livre introuvable.", { status: 404 });

  const supabase = await createClient();
  const { data: book, error } = await supabase.from("books")
    .select("id, title, file_size")
    .eq("id", id)
    .eq("is_published", true)
    .maybeSingle();
  if (error) {
    console.error("Could not authorize book reading.", error);
    return new NextResponse("La lecture est momentanément indisponible.", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (!book) return new NextResponse("Livre introuvable.", { status: 404 });

  const selection = parseRange(request.headers.get("range"), book.file_size);
  if (!selection) {
    return new NextResponse(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${book.file_size}`, "Cache-Control": "no-store" },
    });
  }

  try {
    const object = await getBookFile(id, selection.range);
    if (!object.Body) {
      console.error("Cloudflare R2 returned an empty book response.", { bookId: id });
      return new NextResponse("La lecture est momentanément indisponible.", {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const safeTitle = book.title.replace(/[\r\n"]/g, "").slice(0, 120) || "livre";
    const fallback = safeTitle.replace(/[^a-zA-Z0-9._-]/g, "_") || "livre";
    const partial = selection.range !== undefined;
    const headers = new Headers({
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, no-store",
      "Content-Disposition": `inline; filename="${fallback}.pdf"; filename*=UTF-8''${encodeURIComponent(safeTitle)}.pdf`,
      "Content-Length": String(object.ContentLength ?? selection.end - selection.start + 1),
      "Content-Type": "application/pdf",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    });
    if (partial) headers.set("Content-Range", object.ContentRange ?? `bytes ${selection.start}-${selection.end}/${book.file_size}`);
    return new Response(object.Body.transformToWebStream(), { status: partial ? 206 : 200, headers });
  } catch (error) {
    console.error("Could not stream a book from Cloudflare R2.", error);
    return new NextResponse("La lecture est momentanément indisponible.", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
