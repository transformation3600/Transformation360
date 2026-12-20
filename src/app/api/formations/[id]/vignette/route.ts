import { NextResponse } from "next/server";
import { requireMember } from "@/lib/dal";
import { env } from "@/lib/env";
import { strictRateLimit } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";
import { youtubeThumb } from "@/lib/youtube";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const missing = () => new NextResponse("Vignette introuvable.", { status: 404, headers: { "Cache-Control": "no-store" } });

/**
 * Vignette d'une formation pour un compte non activé. L'image est relayée par le
 * serveur : l'adresse YouTube contient l'identifiant de la vidéo, qui suffirait
 * à la regarder sans activer son compte. Il ne quitte donc jamais le serveur.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await requireMember();
  if (!(await strictRateLimit("training-thumb-user", 240, 60, userId))) {
    return new NextResponse("Trop de requêtes. Réessaie dans une minute.", { status: 429, headers: { "Retry-After": "60", "Cache-Control": "no-store" } });
  }
  const { id } = await params;
  if (!UUID.test(id) || !env.supabaseServiceKey) return missing();

  const { data: video, error } = await createAdminClient()
    .from("training_videos")
    .select("youtube_id, trainings!inner(is_published)")
    .eq("training_id", id)
    .eq("trainings.is_published", true)
    .order("position", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) console.error("Could not load a training thumbnail.", error);
  if (!video) return missing();

  try {
    const image = await fetch(youtubeThumb(video.youtube_id as string), { signal: AbortSignal.timeout(8000) });
    if (!image.ok || !image.body) return missing();
    return new Response(image.body, {
      headers: {
        "Cache-Control": "private, max-age=3600",
        "Content-Type": "image/jpeg",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return missing();
  }
}
