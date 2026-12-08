import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { ForgotForm } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Mot de passe oublié" };

export default async function Page() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <>
      <p className="eyebrow">Récupération</p>
      <h1 className="mt-2 text-[34px] font-semibold leading-[1.1] tracking-tight text-navy">Mot de passe oublié ?</h1>
      <p className="mt-3 text-muted">Reçois un code à six chiffres par mail, puis choisis un nouveau mot de passe.</p>
      <div className="mt-8">
        <ForgotForm siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ""} nonce={nonce} />
      </div>
      <p className="mt-8 text-center text-sm">
        <Link href="/connexion" className="font-semibold text-brand underline-offset-4 hover:underline">
          Retour à la connexion
        </Link>
      </p>
    </>
  );
}
