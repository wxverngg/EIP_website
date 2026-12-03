import type { MetadataRoute } from "next";

/**
 * robots.txt: excluye la API y el portal privado del rastreo e indexación.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/portal-acceso", "/portal-acceso/"],
    },
    sitemap: "https://eippanamalawyers.net/sitemap.xml",
  };
}
