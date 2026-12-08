import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/$", "/confidentialite"], disallow: ["/admin", "/api", "/aujourdhui", "/fiche", "/planification", "/reporting", "/epargne", "/plus", "/activation"] }],
  };
}
