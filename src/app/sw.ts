import { defaultCache } from "@serwist/turbopack/worker";
import { NetworkOnly, type PrecacheEntry, Serwist, type SerwistGlobalConfig } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

interface MinimalSwGlobal {
  __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  addEventListener: (
    type: string,
    listener: (event: PushNotificationEvent) => void,
  ) => void;
  registration: {
    showNotification: (title: string, options?: NotificationOptions) => Promise<void>;
  };
  clients: {
    openWindow: (url: string) => Promise<unknown>;
  };
}

interface PushNotificationEvent extends Event {
  data?: {
    json: () => { title?: string; body?: string; icon?: string; url?: string };
  };
  notification?: {
    close: () => void;
    data?: { url?: string };
  };
  waitUntil: (promise: Promise<unknown>) => void;
}

const sw = self as unknown as MinimalSwGlobal;

const serwist = new Serwist({
  precacheEntries: sw.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    // Never cache API, admin, auth, or payment routes
    {
      matcher: ({ url: { pathname } }) =>
        pathname.startsWith("/api/") ||
        pathname.startsWith("/admin") ||
        pathname.startsWith("/login") ||
        pathname.startsWith("/register") ||
        pathname.startsWith("/my-bookings") ||
        pathname.startsWith("/profile"),
      handler: new NetworkOnly(),
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: "/~offline",
        matcher({ request }) {
          return request.destination === "document";
        },
      },
    ],
  },
});

serwist.addEventListeners();

sw.addEventListener("push", (event) => {
  if (!event.data) return;
  const data = event.data.json();
  event.waitUntil(
    sw.registration.showNotification(data.title || "Atelier Luxe Salon", {
      body: data.body || "You have an appointment update.",
      icon: data.icon || "/icons/icon-192x192.png",
      badge: "/icons/icon-192x192.png",
      data: { url: data.url || "/my-bookings" },
    }),
  );
});

sw.addEventListener("notificationclick", (event) => {
  event.notification?.close();
  const targetUrl = event.notification?.data?.url || "/my-bookings";
  event.waitUntil(sw.clients.openWindow(targetUrl));
});
