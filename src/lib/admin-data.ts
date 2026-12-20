import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { AdminParticipant } from "@/lib/types";

/** Liste de suivi. La fonction SQL refuse tout appelant qui n'est pas de l'équipe. */
export async function getParticipants(): Promise<AdminParticipant[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_participants");
  return ((data ?? []) as AdminParticipant[]).map((p) => ({ ...p, savings_total: Number(p.savings_total) }));
}

export type CodeRequest = { at: string; status: "contacted" | "declined" | null };

/** Comptes non activés ayant demandé un code à l'équipe : identifiant → date et suite donnée. */
export async function getCodeRequests(): Promise<Map<string, CodeRequest>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("id, code_requested_at, code_request_status").eq("status", "pending").not("code_requested_at", "is", null);
  if (error) console.error("Could not load the access code requests.", error);
  return new Map((data ?? []).map((r) => [r.id as string, { at: r.code_requested_at as string, status: (r.code_request_status ?? null) as CodeRequest["status"] }]));
}

/** Libellé d'une demande de code pour les listes de comptes, ou null s'il n'y en a pas. */
export const requestLabel = (request: CodeRequest | undefined) =>
  !request ? null : request.status === "contacted" ? "Contacté pour un code" : request.status === "declined" ? "Demande classée" : "Demande un code";

/** Sessions où il reste une place, pour y rattacher un compte non activé. */
export const codeOptions = (codes: Code[]) =>
  codes
    .filter((c) => c.seats_used < c.seats)
    .map((c) => ({ id: c.id, label: `${c.session_name} · ${c.code} (${c.seats - c.seats_used} place${c.seats - c.seats_used > 1 ? "s" : ""})` }));

export type Code = { id: string; code: string; session_name: string; seats: number; seats_used: number; is_active: boolean; created_at: string };

export async function getCodes(): Promise<Code[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("access_codes").select("id, code, session_name, seats, seats_used, is_active, created_at").order("created_at", { ascending: false });
  return (data ?? []) as Code[];
}
