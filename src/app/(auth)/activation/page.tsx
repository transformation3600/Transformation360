import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActivationForm, CodeRequest, RedeemForm } from "@/components/auth/forms";
import { Button, LinkButton } from "@/components/ui";
import { logoutAction } from "@/lib/actions/auth";
import { getViewer, homeFor, isPending, isStaff } from "@/lib/dal";
import { env } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Activer mon compte" };

export default async function Page() {
  const viewer = await getViewer();
  if (!viewer) redirect("/connexion");

  // Compte déjà créé sans code : il ne manque que le code de formation.
  if (viewer.profile) {
    if (isStaff(viewer.profile.role) || !isPending(viewer.profile)) redirect(homeFor(viewer));
    const hello = `Bonjour, j’ai créé un compte sur TRANSFORMATION 360 (${viewer.profile.first_name} ${viewer.profile.last_name}) et je n’ai pas de code d’accès. Comment en obtenir un ?`;
    const whatsappUrl = env.teamWhatsapp ? `https://wa.me/${env.teamWhatsapp}?text=${encodeURIComponent(hello)}` : undefined;
    return (
      <>
        <p className="eyebrow">Activer mon compte</p>
        <h1 className="mt-2 text-[34px] font-semibold leading-[1.1] tracking-tight text-navy">
          Saisis ton code, <span className="font-serif text-[1.12em] font-normal italic text-brand">tout s’ouvre.</span>
        </h1>
        <p className="mt-3 text-muted">
          Le code remis pendant la formation active la fiche du jour, la planification, le reporting, l’épargne, les formations vidéo et les livres.
        </p>
        <div className="mt-8">
          <RedeemForm />
        </div>
        <div className="mt-8">
          <CodeRequest requested={Boolean(viewer.profile.code_requested_at) && viewer.profile.code_request_status !== "declined"} whatsappUrl={whatsappUrl} />
        </div>
        <LinkButton href="/aujourdhui" variant="ghost" size="sm" block className="mt-6">
          Continuer à découvrir la plateforme
        </LinkButton>
      </>
    );
  }

  // Première connexion Google : prénom et nom proposés à partir du compte, modifiables.
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const meta = (data.user?.user_metadata ?? {}) as { given_name?: string; family_name?: string; full_name?: string };
  const [first, ...rest] = (meta.full_name ?? "").split(" ");

  return (
    <>
      <p className="eyebrow">Dernière étape</p>
      <h1 className="mt-2 text-[34px] font-semibold leading-[1.1] tracking-tight text-navy">
        Termine ton <span className="font-serif text-[1.12em] font-normal italic text-brand">inscription.</span>
      </h1>
      <p className="mt-3 text-muted">
        Tu es connecté avec <strong className="font-semibold text-ink">{viewer.email}</strong>. Avec ton code de formation, ton compte est actif tout de suite. Sans code, tu peux découvrir la plateforme et l’activer plus tard.
      </p>
      <div className="mt-8">
        <ActivationForm defaults={{ first_name: meta.given_name ?? first ?? "", last_name: meta.family_name ?? rest.join(" ") }} />
      </div>
      <form action={logoutAction} className="mt-6">
        <Button variant="ghost" size="sm" block>
          Utiliser un autre compte
        </Button>
      </form>
    </>
  );
}
