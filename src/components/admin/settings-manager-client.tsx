"use client";

import { CheckCircle2, CreditCard, ImageIcon, Mail, ShieldCheck, Store, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { BusinessExperienceCard } from "@/components/admin/business-experience-card";
import { ImagePickerField } from "@/components/admin/image-picker-field";
import { SecurityPanel } from "@/components/shared/security-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { GenderExperienceItem, SalonBusinessTypeValue } from "@/lib/gender";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface MaskedIntegrations {
  razorpay: {
    enabled: boolean;
    keyId: string;
    hasKeySecret: boolean;
    keySecretMasked: string;
    hasWebhookSecret: boolean;
    webhookSecretMasked: string;
  };
  smtp: {
    host: string;
    port: number;
    user: string;
    from: string;
    hasPass: boolean;
    passMasked: string;
  };
  cloudinary: {
    cloudName: string;
    apiKey: string;
    hasApiSecret: boolean;
    apiSecretMasked: string;
  };
  google?: {
    clientId: string;
    hasClientSecret: boolean;
    clientSecretMasked: string;
  };
}

export function SettingsManagerClient({
  salon,
  socialLinks,
  integrations,
  isSuperAdmin = false,
  businessType = "UNISEX",
  genderExperiences = [],
  defaultTab = "studio",
}: {
  salon: {
    name: string;
    tagline: string | null;
    description: string | null;
    email: string;
    phone: string;
    whatsapp: string | null;
    addressLine1: string;
    addressLine2: string | null;
    city: string;
    state: string;
    postalCode: string;
    googleMapsUrl: string | null;
    timezone: string;
    slotIntervalMin: number;
    bookingBufferMin: number;
    advanceBookingDays: number;
    minCancelHours: number;
    allowAdvancePayment: boolean;
    advancePaymentPercent: number;
    allowPayAtSalon: boolean;
    logoUrl: string | null;
    primaryColor: string;
    accentColor: string;
    businessHours: Record<string, { isOpen: boolean; open: string; close: string }>;
  };
  socialLinks: { instagram?: string; facebook?: string; youtube?: string; whatsapp?: string };
  integrations: MaskedIntegrations;
  isSuperAdmin?: boolean;
  businessType?: SalonBusinessTypeValue;
  genderExperiences?: GenderExperienceItem[];
  defaultTab?: "studio" | "experience" | "integrations" | "security";
}) {
  const router = useRouter();
  const [form, setForm] = useState({
    ...salon,
    tagline: salon.tagline ?? "",
    description: salon.description ?? "",
    whatsapp: salon.whatsapp ?? "",
    addressLine2: salon.addressLine2 ?? "",
    googleMapsUrl: salon.googleMapsUrl ?? "",
    logoUrl: salon.logoUrl ?? "",
    socialLinks: {
      instagram: socialLinks.instagram ?? "",
      facebook: socialLinks.facebook ?? "",
      youtube: socialLinks.youtube ?? "",
      whatsapp: socialLinks.whatsapp ?? "",
    },
  });

  const [rzp, setRzp] = useState({
    enabled: integrations.razorpay.enabled,
    keyId: integrations.razorpay.keyId,
    keySecret: "",
    webhookSecret: "",
  });
  const [smtp, setSmtp] = useState({
    host: integrations.smtp.host,
    port: integrations.smtp.port,
    user: integrations.smtp.user,
    from: integrations.smtp.from,
    pass: "",
  });
  const [cloud, setCloud] = useState({
    cloudName: integrations.cloudinary.cloudName,
    apiKey: integrations.cloudinary.apiKey,
    apiSecret: "",
  });
  const [googleAuth, setGoogleAuth] = useState({
    clientId: integrations.google?.clientId ?? "",
    clientSecret: "",
  });
  const [testEmailTo, setTestEmailTo] = useState(salon.email);
  const [saving, setSaving] = useState(false);

  async function saveSettings() {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Could not save settings");
        return;
      }
      toast.success("Website & booking settings updated");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function saveVaultIntegrations() {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/integrations", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          razorpay: {
            enabled: rzp.enabled,
            keyId: rzp.keyId,
            ...(rzp.keySecret ? { keySecret: rzp.keySecret } : {}),
            ...(rzp.webhookSecret ? { webhookSecret: rzp.webhookSecret } : {}),
          },
          smtp: {
            host: smtp.host,
            port: Number(smtp.port),
            user: smtp.user,
            from: smtp.from,
            ...(smtp.pass ? { pass: smtp.pass } : {}),
          },
          cloudinary: {
            cloudName: cloud.cloudName,
            apiKey: cloud.apiKey,
            ...(cloud.apiSecret ? { apiSecret: cloud.apiSecret } : {}),
          },
          google: {
            clientId: googleAuth.clientId,
            ...(googleAuth.clientSecret ? { clientSecret: googleAuth.clientSecret } : {}),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Failed to update encrypted integrations");
        return;
      }
      setRzp((p) => ({ ...p, keySecret: "", webhookSecret: "" }));
      setSmtp((p) => ({ ...p, pass: "" }));
      setCloud((p) => ({ ...p, apiSecret: "" }));
      setGoogleAuth((p) => ({ ...p, clientSecret: "" }));
      toast.success("Razorpay, Email & Cloudinary keys encrypted & saved");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function runIntegrationTest(payload: { action: "test_razorpay" } | { action: "test_email"; to: string }) {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Verification failed");
        return;
      }
      toast.success(data.message || "Verified");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Tabs defaultValue={defaultTab} className="space-y-5">
      <TabsList className="flex h-auto w-full max-w-3xl flex-wrap gap-1 rounded-xl p-1">
        <TabsTrigger value="studio" className="rounded-lg text-xs">
          <Store className="mr-1.5 size-3.5" /> Studio &amp; Booking
        </TabsTrigger>
        <TabsTrigger value="experience" className="rounded-lg text-xs">
          <Users className="mr-1.5 size-3.5" /> Customer Experience
        </TabsTrigger>
        <TabsTrigger value="integrations" className="rounded-lg text-xs">
          <CreditCard className="mr-1.5 size-3.5" /> Razorpay &amp; Email Keys
        </TabsTrigger>
        <TabsTrigger value="security" className="rounded-lg text-xs">
          <ShieldCheck className="mr-1.5 size-3.5" /> Password &amp; Sessions
        </TabsTrigger>
      </TabsList>

      <TabsContent value="experience" className="space-y-5">
        <BusinessExperienceCard
          isSuperAdmin={isSuperAdmin}
          initialBusinessType={businessType}
          initialExperiences={genderExperiences}
        />
      </TabsContent>

      <TabsContent value="studio" className="space-y-5">
        <div className="app-card space-y-4 p-5">
          <h2 className="text-base font-semibold">Branding &amp; Theme</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Salon Name</Label><Input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} /></div>
            <div className="space-y-1"><Label>Tagline</Label><Input value={form.tagline} onChange={(e) => setForm((p) => ({ ...p, tagline: e.target.value }))} /></div>
          </div>
          <div className="space-y-1"><Label>Description</Label><Textarea rows={2} value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} /></div>
          <ImagePickerField
            label="Salon Logo"
            value={form.logoUrl}
            onChange={(url) => setForm((p) => ({ ...p, logoUrl: url }))}
            folder="branding"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Primary Color</Label><Input type="color" value={form.primaryColor} onChange={(e) => setForm((p) => ({ ...p, primaryColor: e.target.value }))} className="h-10 p-1" /></div>
            <div className="space-y-1"><Label>Accent Color</Label><Input type="color" value={form.accentColor} onChange={(e) => setForm((p) => ({ ...p, accentColor: e.target.value }))} className="h-10 p-1" /></div>
          </div>
        </div>

        <div className="app-card space-y-4 p-5">
          <h2 className="text-base font-semibold">Contact, Address &amp; Social Links</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1"><Label>Email</Label><Input value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} /></div>
            <div className="space-y-1"><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} /></div>
            <div className="space-y-1"><Label>WhatsApp</Label><Input value={form.whatsapp} onChange={(e) => setForm((p) => ({ ...p, whatsapp: e.target.value }))} /></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Address Line 1</Label><Input value={form.addressLine1} onChange={(e) => setForm((p) => ({ ...p, addressLine1: e.target.value }))} /></div>
            <div className="space-y-1"><Label>Google Maps URL</Label><Input value={form.googleMapsUrl} onChange={(e) => setForm((p) => ({ ...p, googleMapsUrl: e.target.value }))} /></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1"><Label>City</Label><Input value={form.city} onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))} /></div>
            <div className="space-y-1"><Label>State</Label><Input value={form.state} onChange={(e) => setForm((p) => ({ ...p, state: e.target.value }))} /></div>
            <div className="space-y-1"><Label>Postal Code</Label><Input value={form.postalCode} onChange={(e) => setForm((p) => ({ ...p, postalCode: e.target.value }))} /></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Instagram URL</Label><Input value={form.socialLinks.instagram} onChange={(e) => setForm((p) => ({ ...p, socialLinks: { ...p.socialLinks, instagram: e.target.value } }))} /></div>
            <div className="space-y-1"><Label>WhatsApp Link</Label><Input value={form.socialLinks.whatsapp} onChange={(e) => setForm((p) => ({ ...p, socialLinks: { ...p.socialLinks, whatsapp: e.target.value } }))} /></div>
          </div>
        </div>

        <div className="app-card space-y-4 p-5">
          <h2 className="text-base font-semibold">Slot Engine &amp; Payment Rules</h2>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1"><Label>Timezone</Label><Input value={form.timezone} onChange={(e) => setForm((p) => ({ ...p, timezone: e.target.value }))} /></div>
            <div className="space-y-1"><Label>Slot Interval (m)</Label><Input type="number" value={form.slotIntervalMin} onChange={(e) => setForm((p) => ({ ...p, slotIntervalMin: Number(e.target.value) }))} /></div>
            <div className="space-y-1"><Label>Buffer (m)</Label><Input type="number" value={form.bookingBufferMin} onChange={(e) => setForm((p) => ({ ...p, bookingBufferMin: Number(e.target.value) }))} /></div>
            <div className="space-y-1"><Label>Cancel Window (h)</Label><Input type="number" value={form.minCancelHours} onChange={(e) => setForm((p) => ({ ...p, minCancelHours: Number(e.target.value) }))} /></div>
          </div>
          <div className="flex flex-wrap items-center gap-6 pt-1 text-xs">
            <label className="flex items-center gap-2">
              <Switch checked={form.allowPayAtSalon} onCheckedChange={(v) => setForm((p) => ({ ...p, allowPayAtSalon: v }))} />
              Allow Pay at Salon
            </label>
            <label className="flex items-center gap-2">
              <Switch checked={form.allowAdvancePayment} onCheckedChange={(v) => setForm((p) => ({ ...p, allowAdvancePayment: v }))} />
              Allow Advance Payment ({form.advancePaymentPercent}%)
            </label>
          </div>
        </div>

        <div className="app-card space-y-3 p-5">
          <h2 className="text-base font-semibold">Business Hours</h2>
          {DAYS.map((dayName, idx) => {
            const entry = form.businessHours[String(idx)] ?? { isOpen: true, open: "09:30", close: "20:00" };
            return (
              <div key={dayName} className="flex items-center gap-3 text-xs">
                <span className="w-10 font-medium">{dayName}</span>
                <Switch
                  checked={entry.isOpen}
                  onCheckedChange={(v) =>
                    setForm((p) => ({
                      ...p,
                      businessHours: { ...p.businessHours, [String(idx)]: { ...entry, isOpen: v } },
                    }))
                  }
                />
                <Input
                  type="time"
                  value={entry.open}
                  disabled={!entry.isOpen}
                  className="h-8 w-28"
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      businessHours: { ...p.businessHours, [String(idx)]: { ...entry, open: e.target.value } },
                    }))
                  }
                />
                <Input
                  type="time"
                  value={entry.close}
                  disabled={!entry.isOpen}
                  className="h-8 w-28"
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      businessHours: { ...p.businessHours, [String(idx)]: { ...entry, close: e.target.value } },
                    }))
                  }
                />
              </div>
            );
          })}
        </div>

        <Button size="lg" className="rounded-full px-8" onClick={saveSettings} disabled={saving}>
          {saving ? "Saving Settings..." : "Save Studio Settings"}
        </Button>
      </TabsContent>

      <TabsContent value="integrations" className="space-y-5">
        <div className="rounded-2xl border border-emerald-900/15 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950">
          All secrets (Razorpay Key Secret, Webhook Secret, SMTP Password, Cloudinary API Secret) are encrypted with <strong>AES-256-GCM</strong> before storage and never returned to the browser.
        </div>

        {/* Razorpay Vault */}
        <div className="app-card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CreditCard className="size-4" />
              <h2 className="text-base font-semibold">Razorpay Checkout &amp; Webhooks</h2>
            </div>
            <div className="flex items-center gap-3">
              {integrations.razorpay.hasKeySecret ? (
                <Badge variant="secondary" className="rounded-full text-[11px]">
                  <CheckCircle2 className="mr-1 size-3 text-emerald-700" /> Secret stored ({integrations.razorpay.keySecretMasked})
                </Badge>
              ) : null}
              <Switch checked={rzp.enabled} onCheckedChange={(v) => setRzp((p) => ({ ...p, enabled: v }))} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label>Razorpay Key ID</Label>
              <Input
                value={rzp.keyId}
                onChange={(e) => setRzp((p) => ({ ...p, keyId: e.target.value }))}
                placeholder="rzp_test_..."
              />
            </div>
            <div className="space-y-1">
              <Label>Key Secret (leave blank to keep)</Label>
              <Input
                type="password"
                value={rzp.keySecret}
                onChange={(e) => setRzp((p) => ({ ...p, keySecret: e.target.value }))}
                placeholder={integrations.razorpay.keySecretMasked || "Enter new key secret"}
              />
            </div>
            <div className="space-y-1">
              <Label>Webhook Secret</Label>
              <Input
                type="password"
                value={rzp.webhookSecret}
                onChange={(e) => setRzp((p) => ({ ...p, webhookSecret: e.target.value }))}
                placeholder={integrations.razorpay.webhookSecretMasked || "Enter webhook secret"}
              />
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full text-xs"
            disabled={saving}
            onClick={() => runIntegrationTest({ action: "test_razorpay" })}
          >
            Verify Razorpay Keys
          </Button>
        </div>

        {/* SMTP Vault */}
        <div className="app-card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Mail className="size-4" />
              <h2 className="text-base font-semibold">Email / SMTP Configuration</h2>
            </div>
            {integrations.smtp.hasPass ? (
              <Badge variant="secondary" className="rounded-full text-[11px]">
                Password stored ({integrations.smtp.passMasked})
              </Badge>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label>SMTP Host</Label>
              <Input value={smtp.host} onChange={(e) => setSmtp((p) => ({ ...p, host: e.target.value }))} placeholder="smtp.gmail.com" />
            </div>
            <div className="space-y-1">
              <Label>SMTP Port</Label>
              <Input type="number" value={smtp.port} onChange={(e) => setSmtp((p) => ({ ...p, port: Number(e.target.value) }))} />
            </div>
            <div className="space-y-1">
              <Label>From Address</Label>
              <Input value={smtp.from} onChange={(e) => setSmtp((p) => ({ ...p, from: e.target.value }))} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>SMTP Username</Label>
              <Input value={smtp.user} onChange={(e) => setSmtp((p) => ({ ...p, user: e.target.value }))} placeholder="alerts@atelierluxe.salon" />
            </div>
            <div className="space-y-1">
              <Label>SMTP Password / App Password</Label>
              <Input
                type="password"
                value={smtp.pass}
                onChange={(e) => setSmtp((p) => ({ ...p, pass: e.target.value }))}
                placeholder={integrations.smtp.passMasked || "Enter SMTP password"}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Input
              type="email"
              value={testEmailTo}
              onChange={(e) => setTestEmailTo(e.target.value)}
              placeholder="Recipient email for test"
              className="max-w-xs text-xs"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full text-xs"
              disabled={saving}
              onClick={() => runIntegrationTest({ action: "test_email", to: testEmailTo })}
            >
              Send Test Email
            </Button>
          </div>
        </div>

        {/* Cloudinary Vault */}
        <div className="app-card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImageIcon className="size-4" />
              <h2 className="text-base font-semibold">Cloudinary Cloud Media</h2>
            </div>
            {integrations.cloudinary.hasApiSecret ? (
              <Badge variant="secondary" className="rounded-full text-[11px]">
                Secret stored ({integrations.cloudinary.apiSecretMasked})
              </Badge>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label>Cloud Name</Label>
              <Input value={cloud.cloudName} onChange={(e) => setCloud((p) => ({ ...p, cloudName: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>API Key</Label>
              <Input value={cloud.apiKey} onChange={(e) => setCloud((p) => ({ ...p, apiKey: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>API Secret</Label>
              <Input
                type="password"
                value={cloud.apiSecret}
                onChange={(e) => setCloud((p) => ({ ...p, apiSecret: e.target.value }))}
                placeholder={integrations.cloudinary.apiSecretMasked || "Enter API secret"}
              />
            </div>
          </div>
        </div>

        {/* Google OAuth Vault */}
        <div className="app-card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Google Sign-In (Continue with Google)</h2>
            {integrations.google?.hasClientSecret ? (
              <Badge variant="secondary" className="rounded-full text-[11px]">
                Secret stored ({integrations.google.clientSecretMasked})
              </Badge>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Google Client ID</Label>
              <Input
                value={googleAuth.clientId}
                onChange={(e) => setGoogleAuth((p) => ({ ...p, clientId: e.target.value }))}
                placeholder="xxx.apps.googleusercontent.com"
              />
            </div>
            <div className="space-y-1">
              <Label>Google Client Secret</Label>
              <Input
                type="password"
                value={googleAuth.clientSecret}
                onChange={(e) => setGoogleAuth((p) => ({ ...p, clientSecret: e.target.value }))}
                placeholder={integrations.google?.clientSecretMasked || "Enter client secret"}
              />
            </div>
          </div>
        </div>

        <Button size="lg" className="rounded-full px-8" onClick={saveVaultIntegrations} disabled={saving}>
          {saving ? "Encrypting & Saving..." : "Save Encrypted Keys"}
        </Button>
      </TabsContent>

      <TabsContent value="security">
        <SecurityPanel />
      </TabsContent>
    </Tabs>
  );
}
