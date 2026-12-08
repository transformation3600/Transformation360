import "server-only";
import { randomBytes } from "node:crypto";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Ce fichier n'est PAS un module « use server » : ses fonctions ne sont jamais
// exposées au navigateur. Elles ne s'appellent que depuis du code serveur.

/**
 * Appelée au retour d'une connexion Google. Si un compte avait été créé par mot
 * de passe avec cette adresse SANS preuve de propriété, Google vient de fournir
 * cette preuve : on invalide l'ancien mot de passe et les autres sessions, pour
 * qu'une personne ayant « réservé » l'adresse d'autrui perde tout accès.
 */
export async function securePreexistingAccount(userId: string) {
  if (!env.supabaseServiceKey) return;
  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("email_verified").eq("id", userId).maybeSingle();
  if (!profile || profile.email_verified) return;
  await admin.auth.admin.updateUserById(userId, { password: randomBytes(32).toString("base64url") });
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "others" });
  await admin.from("profiles").update({ email_verified: true }).eq("id", userId);
  await admin.rpc("write_audit", { p_actor: userId, p_action: "account.email_proven_by_google", p_target: userId, p_meta: {} });
}
