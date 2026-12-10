import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminEmailOtpForm } from "@/components/auth/admin-email-otp";
import { Notice } from "@/components/ui";
import { isAdminMfaVerified } from "@/lib/admin-mfa";
import { requireStaffIdentity } from "@/lib/dal";

export const metadata: Metadata = { title: "Vérification de l’administration", robots: { index: false } };

const ERRORS: Record<string, string> = {
  envoi: "Le code n’a pas pu être envoyé. Tu peux réessayer ci-dessous.",
};

function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  if (!name || !domain) return email;
  return `${name.slice(0, 1)}${"*".repeat(Math.max(2, Math.min(name.length - 1, 6)))}@${domain}`;
}

export default async function AdminOtpPage({ searchParams }: { searchParams: Promise<{ erreur?: string | string[] }> }) {
  const viewer = await requireStaffIdentity();
  if (await isAdminMfaVerified(viewer.userId, viewer.sessionId)) redirect("/admin");
  const params = await searchParams;
  const error = typeof params.erreur === "string" ? ERRORS[params.erreur] : undefined;

  return (
    <>
      <p className="eyebrow">Vérification de sécurité</p>
      <h1 className="mt-2 text-[34px] font-semibold leading-[1.1] tracking-tight text-navy">
        Un dernier <span className="font-serif text-[1.12em] font-normal italic text-brand">contrôle.</span>
      </h1>
      <div className="mt-5 space-y-4">
        <p className="text-sm leading-relaxed text-muted">
          Saisis le code à six chiffres envoyé à <strong className="font-semibold text-ink">{maskEmail(viewer.profile.email)}</strong>.
          Il expire dans 10 minutes.
        </p>
        {error && <Notice tone="no">{error}</Notice>}
        <AdminEmailOtpForm />
      </div>
    </>
  );
}
