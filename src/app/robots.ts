import type { MetadataRoute } from "next";

/**
 * robots.txt: excluye la API del rastreo e indexación.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/"],
    },
    sitemap: "https://eippanamalawyers.net/sitemap.xml",
  };
}
