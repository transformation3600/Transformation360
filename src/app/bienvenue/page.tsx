import type { Metadata, Viewport } from "next";
import { Onboarding } from "@/components/onboarding";
import { requireParticipant } from "@/lib/dal";

export const metadata: Metadata = { title: "Bienvenue" };
export const viewport: Viewport = { themeColor: "#0a2f6e" };

// Première visite après la création du compte : le logo s'anime, puis trois
// écrans présentent les outils avant d'arriver sur « Aujourd'hui ».
export default async function WelcomePage() {
  const { profile } = await requireParticipant();
  return <Onboarding firstName={profile.first_name} done="/aujourdhui?bienvenue=1" />;
}
