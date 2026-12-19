import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { RegisterForm } from "@/components/auth/forms";
import { Divider, GoogleButton } from "@/components/auth/google";

export const metadata: Metadata = { title: "Créer mon compte" };

export default async function Page({ searchParams }: PageProps<"/inscription">) {
  const params = await searchParams;
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const code = typeof params.code === "string" ? params.code.slice(0, 31) : undefined;

  return (
    <>
      <p className="eyebrow">Deux minutes</p>
      <h1 className="mt-2 text-[34px] font-semibold leading-[1.1] tracking-tight text-navy">
        Crée ton compte, <span className="font-serif text-[1.12em] font-normal italic text-brand">commence aujourd’hui.</span>
      </h1>
      <p className="mt-3 text-muted">Avec ton code de formation, ton compte est actif tout de suite. Sans code, tu peux découvrir la plateforme et l’activer plus tard.</p>
      <div className="mt-8 space-y-5">
        <GoogleButton label="M’inscrire avec Google" />
        <Divider>ou avec mon adresse mail</Divider>
        <RegisterForm siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ""} nonce={nonce} code={code} />
      </div>
      <p className="mt-8 text-center text-sm text-muted">
        Déjà inscrit ?{" "}
        <Link href="/connexion" className="font-semibold text-brand underline-offset-4 hover:underline">
          Me connecter
        </Link>
      </p>
    </>
  );
}
