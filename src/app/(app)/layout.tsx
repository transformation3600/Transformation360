import type { Viewport } from "next";
import { TabBar, SideNav } from "@/components/app/nav";
import { OutboxSync } from "@/components/outbox";
import { logoutAction } from "@/lib/actions/auth";
import { requireParticipant } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";

// La barre du navigateur prend la couleur du fond papier.
export const viewport: Viewport = { themeColor: "#f5f4ef" };

export default async function AppLayout({ children }: LayoutProps<"/">) {
  // Contrôle d'accès : participant actif uniquement (sinon redirection).
  const viewer = await requireParticipant();
  const supabase = await createClient();
  await supabase.rpc("touch_last_seen");

  return (
    <div className="min-h-dvh">
      <SideNav name={`${viewer.profile.first_name} ${viewer.profile.last_name}`} onLogout={logoutAction} />
      <OutboxSync userId={viewer.userId} />
      <main className="lg:pl-72">{children}</main>
      <TabBar />
    </div>
  );
}
