import { NextResponse, type NextRequest } from "next/server";
import { securePreexistingAccount } from "@/lib/account-security";
import { safeNext } from "@/lib/security";
import { createClient } from "@/lib/supabase/server";

/** Retour de la connexion Google (flux PKCE : le code ne vaut rien sans le cookie du navigateur). */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"), "/aujourdhui");
  const to = (path: string) => {
    const response = NextResponse.redirect(new URL(path, url.origin));
    response.headers.set("Cache-Control", "no-store");
    return response;
  };

  if (!code) return to("/connexion?erreur=google");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return to("/connexion?erreur=lien");

  await securePreexistingAccount(data.user.id);
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, status")
    .eq("id", data.user.id)
    .maybeSingle();
  if (profile?.status === "active" && (profile.role === "admin" || profile.role === "super_admin")) {
    await supabase.auth.signOut();
    return to("/connexion?erreur=admin_magic");
  }
  // Les mises en page décident ensuite : activation, espace participant ou compte suspendu.
  return to(next);
}
