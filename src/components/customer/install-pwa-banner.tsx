"use client";

import { Download, Share, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const emptySubscribe = () => () => {};

function getShowIosBannerSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(display-mode: standalone)").matches) return false;
  if (sessionStorage.getItem("pwa-banner-dismissed")) return false;
  return (
    /iPad|iPhone|iPod/.test(window.navigator.userAgent) &&
    !(window as unknown as { MSStream?: unknown }).MSStream
  );
}

export function InstallPwaBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const isIosHint = useSyncExternalStore(emptySubscribe, getShowIosBannerSnapshot, () => false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(display-mode: standalone)").matches) return;
    if (sessionStorage.getItem("pwa-banner-dismissed")) return;

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  if (dismissed || (!deferredPrompt && !isIosHint)) return null;

  const dismiss = () => {
    setDismissed(true);
    sessionStorage.setItem("pwa-banner-dismissed", "1");
  };

  return (
    <div className="app-card flex items-center justify-between gap-3 px-4 py-3 text-sm">
      <div className="min-w-0">
        <p className="font-semibold text-foreground">Install Atelier Luxe App</p>
        {isIosHint ? (
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            Tap <Share className="inline size-3.5" /> Share then &ldquo;Add to Home Screen&rdquo;.
          </p>
        ) : (
          <p className="mt-0.5 text-xs text-muted-foreground">
            Book faster with offline schedule access &amp; instant reminders.
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {deferredPrompt ? (
          <Button
            size="sm"
            className="rounded-full"
            onClick={async () => {
              await deferredPrompt.prompt();
              await deferredPrompt.userChoice;
              setDeferredPrompt(null);
            }}
          >
            <Download className="mr-1.5 size-3.5" /> Install
          </Button>
        ) : null}
        <Button size="icon" variant="ghost" className="size-8 rounded-full" onClick={dismiss} aria-label="Dismiss">
          <X className="size-4" />
        </Button>
      </div>
    </div>
  );
}
