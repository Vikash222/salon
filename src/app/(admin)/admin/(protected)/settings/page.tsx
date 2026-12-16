import { SettingsManagerClient } from "@/components/admin/settings-manager-client";
import type { GenderExperienceItem, SalonBusinessTypeValue } from "@/lib/gender";
import { isSuperAdminUser, requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { getMaskedIntegrationSettings } from "@/server/services/integration-config.service";
import { parseBusinessHours } from "@/server/services/slot-engine";

export default async function AdminSettingsPage() {
  const admin = await requirePageAdmin("settings:manage");
  const [salon, socialSetting, integrations] = await Promise.all([
    prisma.salon.findUnique({
      where: { id: admin.salonId },
      include: { genderExperiences: { orderBy: { sortOrder: "asc" } } },
    }),
    prisma.setting.findUnique({
      where: { salonId_key: { salonId: admin.salonId, key: "social_links" } },
    }),
    getMaskedIntegrationSettings(admin.salonId),
  ]);

  if (!salon) return null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings, Customer Experience &amp; Security</h1>
        <p className="text-xs text-muted-foreground">
          Configure salon business type, Men/Women categories, studio hours, Razorpay, SMTP email, Cloudinary, and security.
        </p>
      </div>
      <SettingsManagerClient
        isSuperAdmin={isSuperAdminUser(admin)}
        businessType={salon.businessType as SalonBusinessTypeValue}
        genderExperiences={salon.genderExperiences as GenderExperienceItem[]}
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
