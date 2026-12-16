import type { Metadata, Viewport } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { PwaProvider } from "@/components/shared/pwa-provider";
import { getPublicSalonProfile } from "@/server/services/catalog.service";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const salon = await getPublicSalonProfile().catch(() => null);
  const salonName = salon?.name || "Atelier Luxe Salon";
  const logo = salon?.logoUrl || "/icons/icon-192x192.png";

  return {
    title: {
      default: `${salonName} | Book Hair, Skin & Grooming Rituals`,
      template: `%s | ${salonName}`,
    },
    description:
      salon?.description ||
      "Quiet luxury beauty & hair studio. Explore curated treatments, view live stylist slots, and confirm your appointment in seconds.",
    applicationName: salonName,
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: salonName,
    },
    formatDetection: {
      telephone: false,
    },
    icons: {
      icon: logo,
      shortcut: logo,
      apple: logo,
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#FAF9F7",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${geistMono.variable} h-full`}>
      <body className="min-h-full flex flex-col">
        <PwaProvider>
          {children}
          <Toaster position="top-center" richColors />
        </PwaProvider>
      </body>
    </html>
  );
}
