import type { Viewport } from "next";
import { ActivationBanner, LockScope } from "@/components/app/activation";
import { TabBar, SideNav } from "@/components/app/nav";
import { OutboxSync } from "@/components/outbox";
import { logoutAction } from "@/lib/actions/auth";
import { isPending, requireMember } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";

// La barre du navigateur prend la couleur du fond papier.
export const viewport: Viewport = { themeColor: "#f5f4ef" };

export default async function AppLayout({ children }: LayoutProps<"/">) {
  // Contrôle d'accès : participant inscrit (sinon redirection). Un compte non
  // activé parcourt les pages, mais la base ne lui livre ni ne lui laisse écrire
  // aucune donnée.
  const viewer = await requireMember();
  const pending = isPending(viewer.profile);
  if (!pending) {
    const supabase = await createClient();
    await supabase.rpc("touch_last_seen");
  }

  return (
    <div className="min-h-dvh">
      <SideNav name={`${viewer.profile.first_name} ${viewer.profile.last_name}`} onLogout={logoutAction} />
      <OutboxSync userId={viewer.userId} />
      <main className="lg:pl-72">
        {pending ? (
          <>
            <ActivationBanner />
            <LockScope>{children}</LockScope>
          </>
        ) : (
          children
        )}
      </main>
      <TabBar />
    </div>
  );
}
