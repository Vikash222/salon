import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DiscountType } from "@/generated/prisma/client";
import { handleApiError, ValidationError } from "@/lib/errors";
import { getAllowedSegments, type SalonBusinessTypeValue } from "@/lib/gender";
import { prisma } from "@/server/db/prisma";
import { resolveSalonForRequestOrThrow } from "@/server/tenant/resolve-salon";

const couponCheckSchema = z.object({
  code: z.string().trim().min(1),
  subtotalPaise: z.number().int().nonnegative(),
  segment: z.enum(["MEN", "WOMEN"]).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const { code, subtotalPaise, segment } = couponCheckSchema.parse(await request.json());
    const salon = await resolveSalonForRequestOrThrow();
    const normalized = code.toUpperCase();
    const coupon = await prisma.coupon.findUnique({
      where: { salonId_code: { salonId: salon.id, code: normalized } },
    });
    const now = new Date();

    if (
      !coupon ||
      !coupon.isActive ||
      (coupon.startsAt && coupon.startsAt > now) ||
      (coupon.endsAt && coupon.endsAt < now) ||
      (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit)
    ) {
      throw new ValidationError("Coupon code is invalid or expired");
    }

    const allowedSegments = getAllowedSegments(
      salon.businessType as SalonBusinessTypeValue,
      salon.genderExperiences,
    );
    if (!allowedSegments.includes(coupon.segment)) {
      throw new ValidationError("This offer is currently unavailable for this salon configuration");
    }

    if (segment && coupon.segment !== segment) {
      throw new ValidationError(
        `Coupon ${normalized} is only valid for ${coupon.segment === "MEN" ? "Men's" : "Women's"} services`,
      );
    }

    if (subtotalPaise < coupon.minOrderPaise) {
      throw new ValidationError(
        `Minimum order of ₹${Math.round(coupon.minOrderPaise / 100)} required for ${normalized}`,
      );
    }

    let discountPaise =
      coupon.discountType === DiscountType.PERCENT
        ? Math.round((subtotalPaise * coupon.discountValue) / 100)
        : coupon.discountValue;

    if (coupon.maxDiscountPaise) {
      discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
    }
    discountPaise = Math.min(discountPaise, subtotalPaise);

    return NextResponse.json({
      code: coupon.code,
      title: coupon.title,
      segment: coupon.segment,
      discountPaise,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
