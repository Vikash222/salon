import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DiscountType, GenderSegment } from "@/generated/prisma/client";
import { handleApiError, NotFoundError } from "@/lib/errors";
import { couponUpsertSchema } from "@/lib/validations/admin";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { assertSalonOwnership } from "@/server/tenant/resolve-salon";

export async function GET() {
  try {
    const admin = await requireApiAdmin("coupons:manage");
    const coupons = await prisma.coupon.findMany({
      where: { salonId: admin.salonId },
      orderBy: [{ segment: "asc" }, { createdAt: "desc" }],
    });
    return NextResponse.json({ coupons });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireApiAdmin("coupons:manage");
    const input = couponUpsertSchema.parse(await request.json());

    if (input.id) {
      const existing = await prisma.coupon.findUnique({ where: { id: input.id } });
      if (!existing) throw new NotFoundError("Coupon", input.id);
      assertSalonOwnership(existing.salonId, admin.salonId, "Coupon");
    }

    const discountValue =
      input.discountType === "FLAT" ? input.discountValue * 100 : input.discountValue;

    const data = {
      salonId: admin.salonId,
      segment: input.segment as GenderSegment,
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
    revalidatePath("/");
    return NextResponse.json({ coupon }, { status: input.id ? 200 : 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const admin = await requireApiAdmin("coupons:manage");
    const { id } = z.object({ id: z.string().min(1) }).parse(await request.json());
    const existing = await prisma.coupon.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Coupon", id);
    assertSalonOwnership(existing.salonId, admin.salonId, "Coupon");

    await prisma.coupon.delete({ where: { id } });
    revalidateTag("catalog", { expire: 0 });
    revalidatePath("/");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
