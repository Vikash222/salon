import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/server/db/prisma";

export async function getPublicSalonProfile() {
  "use cache";
  cacheLife("minutes");
  cacheTag("salon");

  return prisma.salon.findUnique({ where: { slug: "main" } });
}

export async function getPublicCatalog() {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog");

  const [categories, services, staff, reviews, coupons] = await Promise.all([
    prisma.serviceCategory.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.service.findMany({
      where: { isActive: true },
      include: {
        category: true,
        staffServices: {
          include: {
            staff: true,
          },
        },
      },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.staff.findMany({
      where: { isActive: true },
      include: {
        services: true,
        schedules: { orderBy: { dayOfWeek: "asc" } },
      },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.review.findMany({
      where: { isPublished: true },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    prisma.coupon.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return { categories, services, staff, reviews, coupons };
}

export async function getServiceBySlug(slug: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog", `service:${slug}`);

  return prisma.service.findUnique({
    where: { slug, isActive: true },
    include: {
      category: true,
      staffServices: {
        where: { staff: { isActive: true } },
        include: {
          staff: {
            include: {
              schedules: { orderBy: { dayOfWeek: "asc" } },
            },
          },
        },
      },
      reviews: {
        where: { isPublished: true },
        orderBy: { createdAt: "desc" },
        take: 6,
      },
    },
  });
}
