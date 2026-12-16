"use client";

import { Bell, Download, Share, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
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

function getCanAskNotificationSnapshot(): boolean {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (sessionStorage.getItem("notif-banner-dismissed")) return false;
  return Notification.permission === "default";
}

export function InstallPwaBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [notifDismissed, setNotifDismissed] = useState(false);
  const isIosHint = useSyncExternalStore(emptySubscribe, getShowIosBannerSnapshot, () => false);
  const canAskNotif = useSyncExternalStore(emptySubscribe, getCanAskNotificationSnapshot, () => false);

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

  const showInstall = !dismissed && (Boolean(deferredPrompt) || isIosHint);
  const showNotif = !notifDismissed && canAskNotif;

  if (!showInstall && !showNotif) return null;

  const dismissInstall = () => {
    setDismissed(true);
    sessionStorage.setItem("pwa-banner-dismissed", "1");
  };

  const dismissNotif = () => {
    setNotifDismissed(true);
    sessionStorage.setItem("notif-banner-dismissed", "1");
  };

  async function enableNotifications() {
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        if ("serviceWorker" in navigator && process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) {
          const reg = await navigator.serviceWorker.ready;
          const sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
          });
          await fetch("/api/push/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(sub.toJSON()),
          }).catch(() => undefined);
        }
        toast.success("Booking notifications enabled");
      } else {
        toast.info("Notification permission not granted");
      }
    } catch {
      toast.error("Could not enable notifications");
    } finally {
      dismissNotif();
    }
  }

  return (
    <div className="space-y-2">
      {showInstall ? (
        <div className="app-card flex items-center justify-between gap-3 px-4 py-3 text-sm">
          <div className="min-w-0">
            <p className="font-semibold text-foreground">Install Salon App</p>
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
            <Button
              size="icon"
              variant="ghost"
              className="size-8 rounded-full"
              onClick={dismissInstall}
              aria-label="Dismiss install banner"
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>
      ) : null}

      {showNotif ? (
        <div className="app-card flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
          <div className="flex min-w-0 items-center gap-2.5">
            <Bell className="size-4 shrink-0 text-amber-700" />
            <p className="truncate text-xs text-muted-foreground">
              Allow notifications for instant booking &amp; slot reminders.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button size="sm" variant="secondary" className="h-8 rounded-full text-xs" onClick={enableNotifications}>
              Allow
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="size-7 rounded-full"
              onClick={dismissNotif}
              aria-label="Dismiss notification prompt"
            >
              <X className="size-3.5" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
