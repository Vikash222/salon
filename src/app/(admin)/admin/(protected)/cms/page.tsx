import { CmsManagerClient } from "@/components/admin/cms-manager-client";
import type { GenderExperienceItem, SalonBusinessTypeValue } from "@/lib/gender";
import { isSuperAdminUser, requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { getMaskedIntegrationSettings } from "@/server/services/integration-config.service";
import { parseBusinessHours } from "@/server/services/slot-engine";

export default async function AdminCmsPage() {
  const admin = await requirePageAdmin("cms:manage");
  const canManageSettings = admin.permissions.includes("settings:manage");

  const [pages, salon, socialSetting, integrations] = await Promise.all([
    prisma.cmsPage.findMany({
      where: { salonId: admin.salonId },
      include: { sections: { orderBy: { sortOrder: "asc" } } },
      orderBy: { slug: "asc" },
    }),
    canManageSettings
      ? prisma.salon.findUnique({
          where: { id: admin.salonId },
          include: { genderExperiences: { orderBy: { sortOrder: "asc" } } },
        })
      : null,
    canManageSettings
      ? prisma.setting.findUnique({
          where: { salonId_key: { salonId: admin.salonId, key: "social_links" } },
        })
      : null,
    canManageSettings ? getMaskedIntegrationSettings(admin.salonId) : null,
  ]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Content Management (CMS)</h1>
        <p className="text-xs text-muted-foreground">
          Edit banners, Men/Women promo sections, About, FAQ, Privacy, Terms, SEO, Razorpay keys, Email/SMTP, and studio settings.
        </p>
      </div>
      <CmsManagerClient
        isSuperAdmin={isSuperAdminUser(admin)}
        businessType={(salon?.businessType ?? "UNISEX") as SalonBusinessTypeValue}
        genderExperiences={(salon?.genderExperiences ?? []) as GenderExperienceItem[]}
        pages={pages.map((p) => ({
          ...p,
          content: (p.content as Record<string, unknown>) ?? {},
        }))}
        salon={
          salon
            ? {
                ...salon,
                businessHours: parseBusinessHours(salon.businessHours),
              }
            : null
        }
        socialLinks={(socialSetting?.value as Record<string, string>) ?? {}}
        integrations={integrations}
      />
    </div>
  );
}
