import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
      {
        protocol: "https",
        hostname: "*.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "*.cdninstagram.com",
      },
      {
        protocol: "https",
        hostname: "*.fbcdn.net",
      },
    ],
  },
  async redirects() {
    return [
      // Redirecciones permanentes (301) de rutas comunes de WordPress a la nueva web
      { source: "/es", destination: "/", permanent: true },
      { source: "/es/about", destination: "/about", permanent: true },
      { source: "/es/nosotros", destination: "/about", permanent: true },
      { source: "/es/contact", destination: "/contact", permanent: true },
      { source: "/es/contacto", destination: "/contact", permanent: true },
      { source: "/es/testimonials", destination: "/testimonials", permanent: true },
      { source: "/es/testimonios", destination: "/testimonials", permanent: true },
      { source: "/es/news", destination: "/news", permanent: true },
      { source: "/es/noticias", destination: "/news", permanent: true },
      { source: "/es/:path*", destination: "/", permanent: true },
      { source: "/home", destination: "/", permanent: true },
      { source: "/index.php", destination: "/", permanent: true },
      { source: "/about-us", destination: "/about", permanent: true },
      { source: "/nosotros", destination: "/about", permanent: true },
      { source: "/quienes-somos", destination: "/about", permanent: true },
      { source: "/contact-us", destination: "/contact", permanent: true },
      { source: "/contacto", destination: "/contact", permanent: true },
      { source: "/servicios", destination: "/", permanent: true },
      { source: "/services", destination: "/", permanent: true },
      { source: "/testimonios", destination: "/testimonials", permanent: true },
      { source: "/noticias", destination: "/news", permanent: true },
      { source: "/politica-de-privacidad", destination: "/privacy", permanent: true },
      { source: "/privacy-policy", destination: "/privacy", permanent: true },
      { source: "/terminos-y-condiciones", destination: "/terms", permanent: true },
      { source: "/terms-and-conditions", destination: "/terms", permanent: true },
    ];
  },
  async headers() {
    return [
      // Nota: Las cabeceras de seguridad (CSP, HSTS, X-Frame-Options, etc.)
      // se manejan exclusivamente en src/middleware.ts para evitar duplicación.
      // Aquí solo se definen cabeceras de caché para assets estáticos.

      // Caché de 1 día (sin "immutable"): los archivos de /images y /videos no llevan hash,
      // así que un caché inmutable de 1 año impediría ver cambios (p. ej. el logo).
      {
        source: "/images/(.*)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        source: "/videos/(.*)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
