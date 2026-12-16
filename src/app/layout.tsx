import type { Metadata, Viewport } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { PwaProvider } from "@/components/shared/pwa-provider";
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

export const metadata: Metadata = {
  title: {
    default: "Atelier Luxe Salon | Book Hair, Skin & Nail Rituals",
    template: "%s | Atelier Luxe Salon",
  },
  description:
    "Quiet luxury beauty & hair studio. Explore curated treatments, view live stylist slots, and confirm your appointment in seconds.",
  applicationName: "Atelier Luxe Salon",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Atelier Luxe",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: "/icons/icon-192x192.png",
    apple: "/icons/apple-touch-icon.png",
  },
};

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
