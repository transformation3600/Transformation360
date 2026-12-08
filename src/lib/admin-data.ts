import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { AdminParticipant } from "@/lib/types";

/** Liste de suivi. La fonction SQL refuse tout appelant qui n'est pas de l'équipe. */
export async function getParticipants(): Promise<AdminParticipant[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_participants");
  return ((data ?? []) as AdminParticipant[]).map((p) => ({ ...p, savings_total: Number(p.savings_total) }));
}

export type Code = { id: string; code: string; session_name: string; seats: number; seats_used: number; is_active: boolean; created_at: string };

export async function getCodes(): Promise<Code[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("access_codes").select("id, code, session_name, seats, seats_used, is_active, created_at").order("created_at", { ascending: false });
  return (data ?? []) as Code[];
}
