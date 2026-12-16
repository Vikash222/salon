import { SettingsManagerClient } from "@/components/admin/settings-manager-client";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { getMaskedIntegrationSettings } from "@/server/services/integration-config.service";
import { parseBusinessHours } from "@/server/services/slot-engine";

export default async function AdminSettingsPage() {
  await requirePageAdmin("settings:manage");
  const [salon, socialSetting, integrations] = await Promise.all([
    prisma.salon.findUnique({ where: { slug: "main" } }),
    prisma.setting.findUnique({ where: { key: "social_links" } }),
    getMaskedIntegrationSettings(),
  ]);

  if (!salon) return null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings, Integrations &amp; Security</h1>
        <p className="text-xs text-muted-foreground">
          Configure studio details, Razorpay, SMTP email, Cloudinary, password, and active sessions.
        </p>
      </div>
      <SettingsManagerClient
        salon={{
          ...salon,
          businessHours: parseBusinessHours(salon.businessHours),
        }}
        socialLinks={(socialSetting?.value as Record<string, string>) ?? {}}
        integrations={integrations}
      />
    </div>
  );
}
