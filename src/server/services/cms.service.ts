import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/server/db/prisma";
import { getPublicSalonProfile } from "./catalog.service";

export async function getCachedCmsPage(salonId: string, slug: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("cms", `cms:${salonId}:${slug}`);

  return prisma.cmsPage.findUnique({
    where: { salonId_slug: { salonId, slug } },
    include: {
      sections: {
        where: { isActive: true, salonId },
        orderBy: { sortOrder: "asc" },
      },
    },
  });
}

export async function getCmsPage(slug: string, salonId?: string) {
  let targetSalonId = salonId;
  if (!targetSalonId) {
    const salon = await getPublicSalonProfile();
    if (!salon) return null;
    targetSalonId = salon.id;
  }
  return getCachedCmsPage(targetSalonId, slug);
}

export async function getCachedPublicSettings(salonId: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("settings", `settings:${salonId}`);

  const rows = await prisma.setting.findMany({ where: { salonId } });
  return Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<string, unknown>;
}

export async function getPublicSettings(salonId?: string) {
  let targetSalonId = salonId;
  if (!targetSalonId) {
    const salon = await getPublicSalonProfile();
    if (!salon) return {};
    targetSalonId = salon.id;
  }
  return getCachedPublicSettings(targetSalonId);
}
