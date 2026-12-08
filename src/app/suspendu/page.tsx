import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LogoMark } from "@/components/brand";
import { Button } from "@/components/ui";
import { logoutAction } from "@/lib/actions/auth";
import { getViewer, homeFor } from "@/lib/dal";

export const metadata: Metadata = { title: "Compte suspendu" };

export default async function Page() {
  const viewer = await getViewer();
  if (homeFor(viewer) !== "/suspendu") redirect(homeFor(viewer));
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div className="max-w-sm stagger">
        <LogoMark className="mx-auto size-14" />
        <h1 className="mt-6 text-3xl font-semibold tracking-tight text-navy">Ton compte est suspendu.</h1>
        <p className="mt-3 text-muted">
          L’accès est bloqué, mais toutes tes données sont conservées. Pour le faire réactiver, contacte l’équipe TRANSFORMATION 360 au{" "}
          <a href="tel:+237678196007" className="font-semibold text-ink">+237 678 19 60 07</a>.
        </p>
        <form action={logoutAction} className="mt-8">
          <Button variant="soft" block>Me déconnecter</Button>
        </form>
      </div>
    </div>
  );
}
