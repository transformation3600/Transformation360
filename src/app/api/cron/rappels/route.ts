import { timingSafeEqual } from "node:crypto";
import { type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { runActivationReminders, runScheduledReminders } from "@/lib/messaging";

/**
 * Envoi des rappels programmés. Appelé toutes les 15 minutes par un
 * planificateur (pg_cron de Supabase ou Vercel Cron) avec l'en-tête
 * « Authorization: Bearer <CRON_SECRET> ». Sans le bon secret : 401.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: NextRequest) {
  if (!env.cronSecret || env.cronSecret.length < 16) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${env.cronSecret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return new Response("Unauthorized", { status: 401 });
  const summary = await runScheduledReminders();
  // Dans la même passe : la relance unique des comptes créés sans code.
  const activation = await runActivationReminders().catch((error) => {
    console.error("Activation reminders failed.", error);
    return 0;
  });
  return Response.json({ ok: true, sent: summary.length, summary, activation });
}
