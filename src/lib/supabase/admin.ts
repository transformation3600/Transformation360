import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/**
 * Client « service » : contourne la RLS. À n'utiliser que dans du code serveur,
 * APRÈS avoir vérifié les droits de l'appelant (voir lib/dal.ts), et uniquement
 * pour ce que le client de session ne peut pas faire : créer ou supprimer un
 * compte d'authentification, envoyer les rappels, limiter le débit.
 */
export function createAdminClient() {
  if (!env.supabaseServiceKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY manquante.");
  }
  return createClient(env.supabaseUrl, env.supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
