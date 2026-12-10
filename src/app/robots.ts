import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{
      userAgent: "*",
      allow: ["/$", "/confidentialite"],
      disallow: ["/admin", "/api", "/aujourdhui", "/fiche", "/planification", "/reporting", "/epargne", "/plus", "/activation", "/connexion", "/inscription", "/mot-de-passe-oublie", "/bienvenue", "/hors-ligne", "/suspendu"],
    }],
    sitemap: new URL("/sitemap.xml", process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").toString(),
  };
}
