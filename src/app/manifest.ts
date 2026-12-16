import type { MetadataRoute } from "next";
import { getPublicSalonProfile } from "@/server/services/catalog.service";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const salon = await getPublicSalonProfile().catch(() => null);
  const salonName = salon?.name || "Atelier Luxe Salon";
  const customLogo = salon?.logoUrl;

  return {
    name: salonName,
    short_name: salonName.slice(0, 16),
    description:
      salon?.tagline ||
      "Quiet luxury hair, skin & grooming rituals. Book live stylist slots in seconds.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FAF9F7",
    theme_color: salon?.primaryColor || "#1C1917",
    icons: [
      ...(customLogo
        ? [
            {
              src: customLogo,
              sizes: "192x192",
              type: "image/png",
            },
          ]
        : []),
      {
        src: "/icons/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
