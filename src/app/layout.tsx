import type { Metadata, Viewport } from "next";
import { Instrument_Serif, Poppins } from "next/font/google";
import { ServiceWorker } from "@/components/pwa";
import "./globals.css";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const serif = Instrument_Serif({
  variable: "--font-instrument",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: "TRANSFORMATION 360 — Planifier, Optimiser, Réussir", template: "%s · TRANSFORMATION 360" },
  description:
    "La plateforme de suivi du programme TRANSFORMATION 360 : objectifs du jour, reporting financier et Challenge Épargne 2027, chaque jour depuis ton téléphone.",
  keywords: ["TRANSFORMATION 360", "planification", "objectifs", "finances personnelles", "épargne", "Cameroun"],
  applicationName: "TRANSFORMATION 360",
  category: "education",
  creator: "TRANSFORMATION 360",
  publisher: "TRANSFORMATION 360",
  appleWebApp: { capable: true, title: "T360", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  icons: {
    icon: [{ url: "/pwa-icon/96", type: "image/png", sizes: "96x96" }],
    apple: [{ url: "/pwa-icon/180", type: "image/png", sizes: "180x180" }],
  },
  openGraph: {
    title: "TRANSFORMATION 360 — Planifier, Optimiser, Réussir",
    description: "Transforme tes objectifs en résultats grâce à la planification, au suivi financier et au Challenge Épargne 2027.",
    locale: "fr_FR",
    type: "website",
    url: "/",
    siteName: "TRANSFORMATION 360",
  },
  twitter: {
    card: "summary_large_image",
    title: "TRANSFORMATION 360 — Planifier, Optimiser, Réussir",
    description: "Planifie tes objectifs, suis tes progrès et fais grandir ton épargne.",
    images: [{ url: "/opengraph-image", alt: "TRANSFORMATION 360 — Planifier, Optimiser, Réussir" }],
  },
};

// Chaque page reçoit une Content-Security-Policy avec un nonce unique : le rendu
// doit donc être dynamique partout (une page statique aurait des scripts sans nonce).
export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  themeColor: "#004aad",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${poppins.variable} ${serif.variable} h-full antialiased`}>
      <body className="min-h-full">
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
