import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Atelier Luxe Salon",
    short_name: "Atelier Luxe",
    description:
      "Quiet luxury hair, skin & nail rituals. Book live stylist slots in seconds.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FAF9F7",
    theme_color: "#1C1917",
    icons: [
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
