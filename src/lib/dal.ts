import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isAdminMagicSessionVerified } from "@/lib/admin-auth";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import type { Profile, Role } from "@/lib/types";

/**
 * Couche d'accès aux données d'identité — LE point de contrôle des permissions.
 *
 * Le proxy (src/proxy.ts) n'est qu'un premier filtre de confort. La vraie
 * décision se prend ici, à chaque rendu de page et à chaque action serveur :
 *   requireMember()       → participant inscrit, activé ou non (pages à parcourir)
 *   requireParticipant()  → participant activé (toute action, formations, livres)
 *   requireAdmin()        → administrateur ou super-administrateur actif
 *   requireSuperAdmin()   → super-administrateur actif
 * Et derrière, la RLS de la base refuse de toute façon ce qui n'est pas permis.
 */

export type Viewer = { userId: string; email: string; sessionId: string; profile: Profile | null };

export const getViewer = cache(async (): Promise<Viewer | null> => {
  // Une décision d'accès ne doit jamais être calculée à l'avance ni mise en cache.
  await connection();
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  // getClaims vérifie la signature du jeton : on ne fait jamais confiance au
  // contenu brut d'un cookie.
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", claims.sub)
    .maybeSingle<Profile>();

  return { userId: claims.sub, email: String(claims.email ?? ""), sessionId: claims.session_id, profile: profile ?? null };
});

export const isStaff = (role: Role) => role === "admin" || role === "super_admin";

/** Page d'accueil naturelle d'un visiteur selon son état. */
export function homeFor(viewer: Viewer | null): string {
  if (!viewer) return "/connexion";
  if (!viewer.profile) return "/activation";
  if (viewer.profile.status === "suspended") return "/suspendu";
  return isStaff(viewer.profile.role) ? "/admin" : "/aujourdhui";
}

type Authed = Viewer & { profile: Profile };

/** Compte créé sans code d'accès : il parcourt la plateforme, sans rien pouvoir y faire. */
export const isPending = (profile: Profile) => profile.status === "pending";

/**
 * Participant inscrit, que son compte soit activé ou non. À réserver à
 * l'affichage des pages : la RLS ne livre aucune donnée à un compte non activé.
 */
export async function requireMember(): Promise<Authed> {
  const viewer = await getViewer();
  if (!viewer) redirect("/connexion");
  if (!viewer.profile) redirect("/activation");
  if (viewer.profile.status === "suspended") redirect("/suspendu");
  if (viewer.profile.role !== "participant") redirect("/admin");
  return viewer as Authed;
}

async function requireActive(): Promise<Authed> {
  const viewer = await getViewer();
  if (!viewer) redirect("/connexion");
  if (!viewer.profile) redirect("/activation");
  if (viewer.profile.status === "pending" && viewer.profile.role === "participant") redirect("/activation");
  if (viewer.profile.status !== "active") redirect("/suspendu");
  return viewer as Authed;
}

export async function requireParticipant(): Promise<Authed> {
  const viewer = await requireActive();
  if (viewer.profile.role !== "participant") redirect("/admin");
  return viewer;
}

export async function requireStaffIdentity(): Promise<Authed> {
  const viewer = await requireActive();
  if (!isStaff(viewer.profile.role)) redirect("/aujourdhui");
  return viewer;
}

export async function requireAdmin(): Promise<Authed> {
  const viewer = await requireStaffIdentity();
  if (!(await isAdminMagicSessionVerified(viewer.userId, viewer.sessionId))) redirect("/connexion/admin");
  return viewer;
}

export async function requireSuperAdmin(): Promise<Authed> {
  const viewer = await requireAdmin();
  if (viewer.profile.role !== "super_admin") redirect(isStaff(viewer.profile.role) ? "/admin" : "/aujourdhui");
  return viewer;
}
