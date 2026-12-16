import { Calendar, Sparkles } from "lucide-react";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { BrandMark } from "@/components/shared/brand-mark";
import { Button } from "@/components/ui/button";
import { BottomNav } from "./bottom-nav";

export function CustomerShell({
  children,
  salonName = "Atelier Luxe",
}: {
  children: ReactNode;
  salonName?: string;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark />
            <div className="leading-tight">
              <span className="block text-sm font-semibold tracking-tight">{salonName}</span>
              <span className="block text-[11px] text-muted-foreground">Beauty &amp; Hair Studio</span>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-muted-foreground md:flex">
            <Link href="/services" className="transition-colors hover:text-foreground">
              Services
            </Link>
            <Link href="/about" className="transition-colors hover:text-foreground">
              About
            </Link>
            <Link href="/faq" className="transition-colors hover:text-foreground">
              FAQ
            </Link>
            <Link href="/my-bookings" className="transition-colors hover:text-foreground">
              My Bookings
            </Link>
            <Link href="/profile" className="transition-colors hover:text-foreground">
              Profile
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm" className="rounded-full md:hidden">
              <Link href="/services" aria-label="Explore Services">
                <Sparkles className="size-4" />
              </Link>
            </Button>
            <Button asChild size="sm" className="rounded-full px-4">
              <Link href="/book">
                <Calendar className="mr-1.5 size-3.5" />
                Book Now
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-5 sm:px-6 md:pb-12">
        {children}
      </main>

      <footer className="hidden border-t border-border/70 bg-card/60 py-8 md:block">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-muted-foreground">
          <p>© {salonName}. Crafted for serene appointment care.</p>
          <div className="flex items-center gap-5">
            <Link href="/about" className="hover:text-foreground">About</Link>
            <Link href="/faq" className="hover:text-foreground">FAQ</Link>
            <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
            <Link href="/terms" className="hover:text-foreground">Terms</Link>
            <Link href="/admin" className="font-medium text-foreground hover:underline">Admin Studio</Link>
          </div>
        </div>
      </footer>

      <Suspense fallback={null}>
        <BottomNav />
      </Suspense>
    </div>
  );
}
