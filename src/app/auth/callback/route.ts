import { NextResponse, type NextRequest } from "next/server";
import { securePreexistingAccount } from "@/lib/account-security";
import { safeNext } from "@/lib/security";
import { createClient } from "@/lib/supabase/server";

/** Retour de la connexion Google (flux PKCE : le code ne vaut rien sans le cookie du navigateur). */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"), "/aujourdhui");
  const to = (path: string) => NextResponse.redirect(new URL(path, url.origin));

  if (!code) return to("/connexion?erreur=google");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return to("/connexion?erreur=lien");

  await securePreexistingAccount(data.user.id);
  // Les mises en page décident ensuite : activation, espace participant, administration ou compte suspendu.
  return to(next);
}
