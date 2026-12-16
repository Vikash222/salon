"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Bell, BellRing, CreditCard, Heart, LogOut, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { SecurityPanel } from "@/components/shared/security-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { clientEnv } from "@/lib/env";
import { formatDateInZone, formatPrice } from "@/lib/format";
import { profileUpdateSchema } from "@/lib/validations/auth";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) output[i] = rawData.charCodeAt(i);
  return output;
}

export function ProfileClient({
  user,
  profile,
  favorites,
  payments,
  notifications,
}: {
  user: { id: string; name: string; email: string | null; phone: string | null };
  profile: { loyaltyPoints: number; notes: string | null } | null;
  favorites: Array<{ id: string; slug: string; name: string; pricePaise: number; durationMin: number }>;
  payments: Array<{
    id: string;
    receiptNumber: string;
    amountPaise: number;
    status: string;
    provider: string;
    createdAt: string;
    bookingCode: string;
  }>;
  notifications: Array<{
    id: string;
    title: string;
    body: string;
    createdAt: string;
    readAt: string | null;
  }>;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);

  const form = useForm<z.infer<typeof profileUpdateSchema>>({
    resolver: zodResolver(profileUpdateSchema),
    defaultValues: {
      name: user.name,
      phone: user.phone ?? "",
      notes: profile?.notes ?? "",
    },
  });

  useEffect(() => {
    if ("serviceWorker" in navigator && "PushManager" in window) {
      navigator.serviceWorker.ready
        .then(async (reg) => {
          setPushSupported(true);
          const sub = await reg.pushManager.getSubscription();
          setPushSubscribed(Boolean(sub));
        })
        .catch(() => undefined);
    }
  }, []);

  async function onSaveProfile(values: z.infer<typeof profileUpdateSchema>) {
    setSaving(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        toast.error("Could not update profile");
        return;
      }
      toast.success("Profile saved");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function togglePush() {
    if (!clientEnv.NEXT_PUBLIC_VAPID_PUBLIC_KEY) {
      toast.error("VAPID push keys are not configured");
      return;
    }
    try {
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: existing.endpoint }),
        });
        await existing.unsubscribe();
        setPushSubscribed(false);
        toast.info("Push reminders turned off");
      } else {
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(clientEnv.NEXT_PUBLIC_VAPID_PUBLIC_KEY),
        });
        await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sub.toJSON()),
        });
        setPushSubscribed(true);
        toast.success("Push reminders enabled");
      }
    } catch {
      toast.error("Enable notifications in browser settings to subscribe");
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    toast.success("Signed out");
    router.push("/");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="app-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="text-xs text-muted-foreground">{user.email || user.phone}</p>
          <h1 className="text-2xl font-semibold tracking-tight">{user.name}</h1>
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
            <Sparkles className="size-3.5" /> {profile?.loyaltyPoints ?? 0} Loyalty Points
          </div>
        </div>
        <Button variant="outline" size="sm" className="rounded-full" onClick={handleLogout}>
          <LogOut className="mr-1.5 size-3.5" /> Sign Out
        </Button>
      </div>

      <Tabs defaultValue="account" className="space-y-4">
        <TabsList className="grid w-full grid-cols-5 rounded-xl">
          <TabsTrigger value="account" className="rounded-lg text-xs">Account</TabsTrigger>
          <TabsTrigger value="security" className="rounded-lg text-xs">Security</TabsTrigger>
          <TabsTrigger value="favorites" className="rounded-lg text-xs">Favorites</TabsTrigger>
          <TabsTrigger value="payments" className="rounded-lg text-xs">Payments</TabsTrigger>
          <TabsTrigger value="alerts" className="rounded-lg text-xs">Alerts</TabsTrigger>
        </TabsList>

        <TabsContent value="account" className="space-y-4">
          <form onSubmit={form.handleSubmit(onSaveProfile)} className="app-card space-y-4 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="prof-name">Full Name</Label>
                <Input id="prof-name" {...form.register("name")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prof-phone">Phone</Label>
                <Input id="prof-phone" {...form.register("phone")} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prof-notes">Service Preferences</Label>
              <Textarea id="prof-notes" rows={2} {...form.register("notes")} />
            </div>
            <Button type="submit" className="rounded-full" disabled={saving}>
              {saving ? "Saving..." : "Save Profile"}
            </Button>
          </form>

          {pushSupported ? (
            <div className="app-card flex items-center justify-between gap-4 p-4">
              <div className="flex items-center gap-3">
                <BellRing className="size-5 text-foreground" />
                <div>
                  <p className="text-sm font-semibold">Appointment Push Reminders</p>
                  <p className="text-xs text-muted-foreground">
                    Receive confirmation and reminder alerts on this device.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant={pushSubscribed ? "outline" : "default"}
                size="sm"
                className="rounded-full"
                onClick={togglePush}
              >
                {pushSubscribed ? "Disable" : "Enable"}
              </Button>
            </div>
          ) : null}
        </TabsContent>

        <TabsContent value="security">
          <SecurityPanel />
        </TabsContent>

        <TabsContent value="favorites" className="space-y-3">
          {favorites.length === 0 ? (
            <div className="app-card p-6 text-center text-sm text-muted-foreground">
              <Heart className="mx-auto mb-2 size-5" />
              Tap the heart icon on any service to bookmark it here.
            </div>
          ) : (
            favorites.map((svc) => (
              <div key={svc.id} className="app-card flex items-center justify-between p-4">
                <div>
                  <p className="text-sm font-semibold">{svc.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {formatPrice(svc.pricePaise)} • {svc.durationMin} min
                  </p>
                </div>
                <Button asChild size="sm" className="rounded-full">
                  <Link href={`/book?service=${svc.id}`}>Book</Link>
                </Button>
              </div>
            ))
          )}
        </TabsContent>

        <TabsContent value="payments" className="space-y-3">
          {payments.length === 0 ? (
            <div className="app-card p-6 text-center text-sm text-muted-foreground">
              <CreditCard className="mx-auto mb-2 size-5" />
              No payments recorded yet.
            </div>
          ) : (
            payments.map((p) => (
              <div key={p.id} className="app-card flex items-center justify-between p-4">
                <div>
                  <p className="font-mono text-xs text-muted-foreground">
                    {p.receiptNumber} • {p.bookingCode}
                  </p>
                  <p className="text-sm font-medium">{p.provider.replace("_", " ")}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatDateInZone(p.createdAt)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-sm font-semibold">{formatPrice(p.amountPaise)}</p>
                  <Badge variant="secondary" className="mt-1 rounded-full text-[10px]">
                    {p.status}
                  </Badge>
                </div>
              </div>
            ))
          )}
        </TabsContent>

        <TabsContent value="alerts" className="space-y-2.5">
          {notifications.length === 0 ? (
            <div className="app-card p-6 text-center text-sm text-muted-foreground">
              <Bell className="mx-auto mb-2 size-5" />
              You&apos;re all caught up.
            </div>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className="app-card p-4">
                <p className="text-sm font-semibold">{n.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">{n.body}</p>
              </div>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
