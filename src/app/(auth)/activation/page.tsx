import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActivationForm } from "@/components/auth/forms";
import { Button } from "@/components/ui";
import { logoutAction } from "@/lib/actions/auth";
import { getViewer, homeFor } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Activer mon compte" };

export default async function Page() {
  const viewer = await getViewer();
  if (!viewer) redirect("/connexion");
  if (viewer.profile) redirect(homeFor(viewer));

  // Prénom et nom proposés à partir du compte Google, modifiables.
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const meta = (data.user?.user_metadata ?? {}) as { given_name?: string; family_name?: string; full_name?: string };
  const [first, ...rest] = (meta.full_name ?? "").split(" ");

  return (
    <>
      <p className="eyebrow">Dernière étape</p>
      <h1 className="mt-2 text-[34px] font-semibold leading-[1.1] tracking-tight text-navy">
        Active ton compte avec <span className="font-serif text-[1.12em] font-normal italic text-brand">ton code.</span>
      </h1>
      <p className="mt-3 text-muted">
        Tu es connecté avec <strong className="font-semibold text-ink">{viewer.email}</strong>. Il ne manque que le code reçu pendant la formation.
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
