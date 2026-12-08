import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "@/lib/env";

/**
 * Client Supabase lié à la session du visiteur. Il agit avec SES droits :
 * toutes les requêtes passent par les règles RLS de la base.
 *
 * Les jetons de session vivent dans des cookies HttpOnly : le JavaScript du
 * navigateur ne peut pas les lire, ce qui neutralise le vol de session par XSS.
 * C'est possible parce que l'application ne parle à Supabase que depuis le serveur.
 */
export async function createClient() {
  const store = await cookies();
  return createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) {
            store.set(name, value, {
              ...options,
              httpOnly: true,
              secure: env.isProd,
              sameSite: "lax",
              path: "/",
            });
          }
        } catch {
          // Appel depuis un composant serveur : l'écriture de cookies y est
          // impossible, et le proxy s'occupe déjà de rafraîchir la session.
        }
      },
    },
  });
}
