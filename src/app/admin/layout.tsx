import type { Metadata } from "next";
import { AdminNav } from "@/components/admin/nav";
import { logoutAction } from "@/lib/actions/auth";
import { requireAdmin } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: { default: "Administration", template: "%s · Administration T360" }, robots: { index: false } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  // Contrôle d'accès : équipe active uniquement. Un participant est renvoyé chez lui.
  const { profile } = await requireAdmin();
  const supabase = await createClient();
  await supabase.rpc("touch_last_seen");

  return (
    <div className="min-h-dvh">
      <AdminNav name={`${profile.first_name} ${profile.last_name}`} isSuper={profile.role === "super_admin"} onLogout={logoutAction} />
      <main className="lg:pl-72">
        <div className="mx-auto w-full max-w-4xl px-4 pb-16 pt-6 sm:px-6 lg:px-10 lg:pt-12">{children}</div>
      </main>
    </div>
  );
}
