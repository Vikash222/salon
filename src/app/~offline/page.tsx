import { WifiOff } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function OfflinePage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="app-card max-w-sm space-y-4 p-6 text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <WifiOff className="size-5" />
        </div>
        <h1 className="text-xl font-semibold tracking-tight">You&apos;re Offline</h1>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Live slot availability and online payments require an active connection. Reconnect to
          finish booking at Atelier Luxe Salon.
        </p>
        <Button asChild className="w-full rounded-full">
          <Link href="/">Retry Connection</Link>
        </Button>
      </div>
    </div>
  );
}
