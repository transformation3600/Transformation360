import type { Metadata } from "next";
import { DeleteAccount, PasswordForm, ProfileForm } from "@/components/app/profile";
import { Page, PageHeader } from "@/components/app/shell";
import { PushToggle } from "@/components/pwa";
import { Card, CardTitle } from "@/components/ui";
import { requireParticipant } from "@/lib/dal";

export const metadata: Metadata = { title: "Mon profil" };

export default async function ProfilePage() {
  const { profile } = await requireParticipant();
  return (
    <Page>
      <PageHeader back="/plus" title="Mon" accent="profil." />
      <div className="space-y-4 stagger">
        <Card>
          <CardTitle>Rappels sur ce téléphone</CardTitle>
          <p className="-mt-2 mb-4 text-sm text-muted">Reçois une notification le matin pour tes objectifs et le soir pour ton bilan.</p>
          <PushToggle vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
        </Card>
        <ProfileForm profile={profile} />
        <PasswordForm />
        <DeleteAccount />
      </div>
    </Page>
  );
}
