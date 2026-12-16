import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DiscountType } from "@/generated/prisma/client";
import { handleApiError, ValidationError } from "@/lib/errors";
import { prisma } from "@/server/db/prisma";

const couponCheckSchema = z.object({
  code: z.string().trim().min(1),
  subtotalPaise: z.number().int().nonnegative(),
});

export async function POST(request: NextRequest) {
  try {
    const { code, subtotalPaise } = couponCheckSchema.parse(await request.json());
    const normalized = code.toUpperCase();
    const coupon = await prisma.coupon.findUnique({ where: { code: normalized } });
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
      discountPaise,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
