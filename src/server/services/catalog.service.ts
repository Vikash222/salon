import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getAllowedSegments, type GenderExperienceItem, type SalonBusinessTypeValue } from "@/lib/gender";
import { prisma } from "@/server/db/prisma";
import { getDefaultSalonSlug } from "@/server/tenant/resolve-salon";

export async function getCachedSalonBySlug(slug: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("salon", "gender-experience", `salon:${slug}`);

  return prisma.salon.findFirst({
    where: { slug, isActive: true },
    include: { genderExperiences: { orderBy: { sortOrder: "asc" } } },
  });
}

export async function getPublicSalonProfile(hint?: { salonSlug?: string | null; salonId?: string | null }) {
  "use cache";
  cacheLife("minutes");
  cacheTag("salon", "gender-experience");

  if (hint?.salonId) {
    return prisma.salon.findFirst({
      where: { id: hint.salonId, isActive: true },
      include: { genderExperiences: { orderBy: { sortOrder: "asc" } } },
    });
  }
  const slug = hint?.salonSlug || getDefaultSalonSlug();
  return prisma.salon.findFirst({
    where: { slug, isActive: true },
    include: { genderExperiences: { orderBy: { sortOrder: "asc" } } },
  });
}

export async function getCachedCatalogForSalon(salonId: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog", "gender-experience", `catalog:${salonId}`);

  const [salon, genderExperiences, categories, services, staff, reviews, coupons] =
    await Promise.all([
      prisma.salon.findUnique({
        where: { id: salonId },
        select: { id: true, businessType: true },
      }),
      prisma.genderExperience.findMany({
        where: { salonId },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.serviceCategory.findMany({
        where: { salonId, isActive: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.service.findMany({
        where: { salonId, isActive: true, category: { isActive: true } },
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
        where: { salonId, isActive: true },
        include: {
          services: true,
          schedules: { orderBy: { dayOfWeek: "asc" } },
        },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.review.findMany({
        where: { salonId, isPublished: true },
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
      prisma.coupon.findMany({
        where: { salonId, isActive: true },
        orderBy: { createdAt: "desc" },
      }),
    ]);

  const businessType = (salon?.businessType ?? "UNISEX") as SalonBusinessTypeValue;
  const allowedSegments = getAllowedSegments(businessType, genderExperiences);

  return {
    businessType,
    allowedSegments,
    genderExperiences: genderExperiences as GenderExperienceItem[],
    categories,
    services,
    staff,
    reviews,
    coupons,
  };
}

export async function getPublicCatalog(salonId?: string) {
  let targetSalonId = salonId;
  if (!targetSalonId) {
    const salon = await getPublicSalonProfile();
    if (!salon) {
      return {
        businessType: "UNISEX" as SalonBusinessTypeValue,
        allowedSegments: [] as Array<"MEN" | "WOMEN">,
        genderExperiences: [] as GenderExperienceItem[],
        categories: [],
        services: [],
        staff: [],
        reviews: [],
        coupons: [],
      };
    }
    targetSalonId = salon.id;
  }
  return getCachedCatalogForSalon(targetSalonId);
}

export async function getCachedServiceBySlug(salonId: string, slug: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog", "gender-experience", `service:${salonId}:${slug}`);

  return prisma.service.findFirst({
    where: { salonId, slug, isActive: true },
    include: {
      category: true,
      staffServices: {
        where: { staff: { isActive: true, salonId } },
        include: {
          staff: {
            include: {
              schedules: { orderBy: { dayOfWeek: "asc" } },
            },
          },
        },
      },
      reviews: {
        where: { isPublished: true, salonId },
        orderBy: { createdAt: "desc" },
        take: 6,
      },
    },
  });
}

export async function getServiceBySlug(slug: string, salonId?: string) {
  const salon = await getPublicSalonProfile(salonId ? { salonId } : undefined);
  if (!salon) return null;
  const service = await getCachedServiceBySlug(salon.id, slug);
  if (!service) return null;

  const allowedSegments = getAllowedSegments(
    salon.businessType as SalonBusinessTypeValue,
    salon.genderExperiences,
  );
  const isSegmentAvailable =
    allowedSegments.includes(service.segment) && service.category.isActive;

  return {
    ...service,
    salonBusinessType: salon.businessType as SalonBusinessTypeValue,
    allowedSegments,
    isSegmentAvailable,
  };
}
