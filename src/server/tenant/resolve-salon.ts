import "server-only";
import { headers } from "next/headers";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import {
  getAllowedSegments,
  type GenderSegmentType,
  type SalonBusinessTypeValue,
} from "@/lib/gender";
import { prisma } from "@/server/db/prisma";

export function getDefaultSalonSlug(): string {
  return process.env.DEFAULT_SALON_SLUG?.trim() || "main";
}

/**
 * Pure database lookup without reading request headers (safe inside static shells & "use cache").
 */
export async function resolvePublicSalon(hint?: {
  salonSlug?: string | null;
  salonId?: string | null;
}) {
  if (hint?.salonId) {
    const byId = await prisma.salon.findFirst({
      where: { id: hint.salonId, isActive: true },
      include: { genderExperiences: { orderBy: { sortOrder: "asc" } } },
    });
    if (byId) return byId;
  }

  if (hint?.salonSlug) {
    const bySlug = await prisma.salon.findFirst({
      where: { slug: hint.salonSlug, isActive: true },
      include: { genderExperiences: { orderBy: { sortOrder: "asc" } } },
    });
    if (bySlug) return bySlug;
  }

  const defaultSlug = getDefaultSalonSlug();
  const primary = await prisma.salon.findFirst({
    where: { slug: defaultSlug, isActive: true },
    include: { genderExperiences: { orderBy: { sortOrder: "asc" } } },
  });
  if (primary) return primary;

  return prisma.salon.findFirst({
    where: { isActive: true },
    include: { genderExperiences: { orderBy: { sortOrder: "asc" } } },
    orderBy: { createdAt: "asc" },
  });
}

/**
 * Request-aware tenant resolver (only call inside API routes or <Suspense> boundaries).
 * Matches x-salon-slug header or Salon.customDomain, falling back to resolvePublicSalon().
 */
export async function resolveSalonForRequest(hint?: {
  salonSlug?: string | null;
  salonId?: string | null;
}) {
  if (hint?.salonId || hint?.salonSlug) {
    return resolvePublicSalon(hint);
  }

  try {
    const reqHeaders = await headers();
    const headerSlug = reqHeaders.get("x-salon-slug")?.trim();
    if (headerSlug) {
      const byHeader = await prisma.salon.findFirst({
        where: { slug: headerSlug, isActive: true },
        include: { genderExperiences: { orderBy: { sortOrder: "asc" } } },
      });
      if (byHeader) return byHeader;
    }

    const rawHost = (reqHeaders.get("x-forwarded-host") || reqHeaders.get("host") || "")
      .split(":")[0]
      .trim()
      .toLowerCase();

    if (rawHost && rawHost !== "localhost" && rawHost !== "127.0.0.1") {
      const byDomain = await prisma.salon.findFirst({
        where: { customDomain: rawHost, isActive: true },
        include: { genderExperiences: { orderBy: { sortOrder: "asc" } } },
      });
      if (byDomain) return byDomain;
    }
  } catch {
    // headers() unavailable in test/script contexts
  }

  return resolvePublicSalon();
}

export async function resolveSalonForRequestOrThrow(hint?: {
  salonSlug?: string | null;
  salonId?: string | null;
}) {
  const salon = await resolveSalonForRequest(hint);
  if (!salon) throw new NotFoundError("Salon");
  return salon;
}

export async function getAllowedSegmentsForSalonId(salonId: string): Promise<GenderSegmentType[]> {
  const salon = await prisma.salon.findUnique({
    where: { id: salonId },
    select: {
      businessType: true,
      genderExperiences: { select: { segment: true, isEnabled: true } },
    },
  });
  if (!salon) return [];
  return getAllowedSegments(salon.businessType as SalonBusinessTypeValue, salon.genderExperiences);
}

export function assertSalonOwnership(
  entitySalonId: string | null | undefined,
  adminSalonId: string,
  entityName = "Resource",
) {
  if (!entitySalonId || entitySalonId !== adminSalonId) {
    throw new ForbiddenError(`${entityName} belongs to another salon`);
  }
}
