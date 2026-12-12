import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { LoginForm } from "@/components/auth/forms";
import { Divider, GoogleButton } from "@/components/auth/google";
import { Notice } from "@/components/ui";
import { safeNext } from "@/lib/security";

export const metadata: Metadata = { title: "Connexion" };

const ERRORS: Record<string, string> = {
  google: "La connexion avec Google n’a pas abouti. Réessaie.",
  config: "La plateforme n’est pas encore reliée à sa base de données.",
  lien: "Ce lien de connexion a expiré. Réessaie.",
  admin_magic: "Les comptes administrateur se connectent avec leur lien sécurisé par e-mail.",
};

export default async function Page({ searchParams }: PageProps<"/connexion">) {
  const params = await searchParams;
  const next = safeNext(params.next, "");
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const error = typeof params.erreur === "string" ? ERRORS[params.erreur] : undefined;

  return (
    <>
      <p className="eyebrow">Bon retour</p>
      <h1 className="mt-2 text-[34px] font-semibold leading-[1.1] tracking-tight text-navy">
        Reprends là où tu <span className="font-serif text-[1.12em] font-normal italic text-brand">t’es arrêté.</span>
      </h1>
      <div className="mt-8 space-y-5">
        {params.compte === "cree" && <Notice tone="ok">Ton compte est créé. Connecte-toi pour commencer.</Notice>}
        {error && <Notice tone="no">{error}</Notice>}
        <GoogleButton next={next} />
        <Divider />
        <LoginForm next={next} siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ""} nonce={nonce} />
      </div>
      <p className="mt-8 text-center text-sm text-muted">
        Pas encore de compte ?{" "}
        <Link href="/inscription" className="font-semibold text-brand underline-offset-4 hover:underline">
          Créer mon compte avec mon code
        </Link>
      </p>
      <p className="mt-3 text-center text-sm text-muted">
        Équipe administrative ?{" "}
        <Link href="/connexion/admin" className="font-semibold text-brand underline-offset-4 hover:underline">
          Connexion sécurisée
        </Link>
      </p>
    </>
  );
}
