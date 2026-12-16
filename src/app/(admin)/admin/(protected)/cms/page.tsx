import { CmsManagerClient } from "@/components/admin/cms-manager-client";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { getMaskedIntegrationSettings } from "@/server/services/integration-config.service";
import { parseBusinessHours } from "@/server/services/slot-engine";

export default async function AdminCmsPage() {
  const admin = await requirePageAdmin("cms:manage");
  const canManageSettings = admin.permissions.includes("settings:manage");

  const [pages, salon, socialSetting, integrations] = await Promise.all([
    prisma.cmsPage.findMany({
      include: { sections: { orderBy: { sortOrder: "asc" } } },
      orderBy: { slug: "asc" },
    }),
    canManageSettings ? prisma.salon.findUnique({ where: { slug: "main" } }) : null,
    canManageSettings ? prisma.setting.findUnique({ where: { key: "social_links" } }) : null,
    canManageSettings ? getMaskedIntegrationSettings() : null,
  ]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Content Management (CMS)</h1>
        <p className="text-xs text-muted-foreground">
          Edit banners, offers, About, FAQ, Privacy, Terms, SEO, Razorpay keys, Email/SMTP, and studio settings.
        </p>
      </div>
      <CmsManagerClient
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
