import type { Metadata } from "next";
import { headers } from "next/headers";
import { AdminMagicLinkForm } from "@/components/auth/admin-magic-link";
import { Notice } from "@/components/ui";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Connexion administrateur", robots: { index: false } };

const ERRORS: Record<string, string> = {
  lien: "Ce lien est invalide ou a expiré. Demande-en un nouveau.",
};

export default async function AdminMagicLinkPage({
  searchParams,
}: {
  searchParams: Promise<{ erreur?: string | string[] }>;
}) {
  const params = await searchParams;
  const error = typeof params.erreur === "string" ? ERRORS[params.erreur] : undefined;
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <>
      <p className="eyebrow">Espace sécurisé</p>
      <h1 className="mt-2 text-[34px] font-semibold leading-[1.1] tracking-tight text-navy">
        Connexion de <span className="font-serif text-[1.12em] font-normal italic text-brand">l’équipe.</span>
      </h1>
      <p className="mt-3 text-muted">
        Saisis l’adresse e-mail autorisée. Un lien à usage unique, valable 10 minutes, sera envoyé si elle est habilitée.
      </p>
      <div className="mt-8 space-y-4">
        {error && <Notice tone="no">{error}</Notice>}
        <AdminMagicLinkForm siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ""} nonce={nonce} />
      </div>
      <p className="mt-8 text-center text-sm text-muted">
        Participant ?{" "}
        {/* Lien complet vers le site public : l'espace participant vit sur un autre domaine. */}
        <a href={`${env.siteUrl}/connexion`} className="font-semibold text-brand underline-offset-4 hover:underline">
          Connexion classique
        </a>
      </p>
    </>
  );
}
