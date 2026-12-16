import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/server/db/prisma";

export async function getCmsPage(slug: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("cms", `cms:${slug}`);

  return prisma.cmsPage.findUnique({
    where: { slug },
    include: {
      sections: {
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
      },
    },
  });
}

export async function getPublicSettings() {
  "use cache";
  cacheLife("minutes");
  cacheTag("settings");

  const rows = await prisma.setting.findMany();
  return Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<string, unknown>;
}
