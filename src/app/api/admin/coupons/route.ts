import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DiscountType } from "@/generated/prisma/client";
import { handleApiError, NotFoundError } from "@/lib/errors";
import { couponUpsertSchema } from "@/lib/validations/admin";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export async function GET() {
  try {
    await requireApiAdmin("coupons:manage");
    const coupons = await prisma.coupon.findMany({ orderBy: { createdAt: "desc" } });
    return NextResponse.json({ coupons });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireApiAdmin("coupons:manage");
    const input = couponUpsertSchema.parse(await request.json());
    const salon = await prisma.salon.findUnique({ where: { slug: "main" } });
    if (!salon) throw new NotFoundError("Salon");

    const discountValue =
      input.discountType === "FLAT" ? input.discountValue * 100 : input.discountValue;

    const data = {
      salonId: salon.id,
      code: input.code.toUpperCase(),
      title: input.title,
      description: input.description || null,
      discountType: input.discountType as DiscountType,
      discountValue,
      minOrderPaise: Math.round(input.minOrderInr * 100),
      maxDiscountPaise: input.maxDiscountInr ? Math.round(input.maxDiscountInr * 100) : null,
      usageLimit: input.usageLimit ?? null,
      isActive: input.isActive,
    };

    const coupon = input.id
      ? await prisma.coupon.update({ where: { id: input.id }, data })
      : await prisma.coupon.create({ data });

    revalidateTag("catalog", { expire: 0 });
    return NextResponse.json({ coupon }, { status: input.id ? 200 : 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireApiAdmin("coupons:manage");
    const { id } = z.object({ id: z.string().min(1) }).parse(await request.json());
    await prisma.coupon.delete({ where: { id } });
    revalidateTag("catalog", { expire: 0 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
