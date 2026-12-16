import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { GenderSegment } from "@/generated/prisma/client";
import { handleApiError, NotFoundError, ValidationError } from "@/lib/errors";
import { serviceUpsertSchema } from "@/lib/validations/admin";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";
import { assertSalonOwnership } from "@/server/tenant/resolve-salon";

export async function GET() {
  try {
    const admin = await requireApiAdmin("services:manage");
    const services = await prisma.service.findMany({
      where: { salonId: admin.salonId },
      include: { category: true, staffServices: true },
      orderBy: [{ segment: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    });
    return NextResponse.json({ services });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireApiAdmin("services:manage");
    const input = serviceUpsertSchema.parse(await request.json());

    if (input.id) {
      const existing = await prisma.service.findUnique({ where: { id: input.id } });
      if (!existing) throw new NotFoundError("Service", input.id);
      assertSalonOwnership(existing.salonId, admin.salonId, "Service");
    }

    const category = await prisma.serviceCategory.findUnique({ where: { id: input.categoryId } });
    if (!category) throw new NotFoundError("Category", input.categoryId);
    assertSalonOwnership(category.salonId, admin.salonId, "Category");

    if (category.segment !== input.segment) {
      throw new ValidationError(
        `Service segment (${input.segment}) must match the selected category (${category.segment})`,
      );
    }

    const pricePaise = Math.round(input.priceInr * 100);
    const discountPricePaise = input.discountPriceInr
      ? Math.round(input.discountPriceInr * 100)
      : null;

    const payload = {
      salonId: admin.salonId,
      segment: input.segment as GenderSegment,
      categoryId: input.categoryId,
      name: input.name,
      slug: input.slug,
      shortDesc: input.shortDesc || null,
      description: input.description,
      durationMin: input.durationMin,
      bufferAfterMin: input.bufferAfterMin,
      pricePaise,
      discountPricePaise,
      imageUrl: input.imageUrl || "/images/salon/service-hair.png",
      isFeatured: input.isFeatured,
      isPopular: input.isPopular,
      isActive: input.isActive,
      sortOrder: input.sortOrder,
    };

    const service = input.id
      ? await prisma.service.update({ where: { id: input.id }, data: payload })
      : await prisma.service.create({ data: payload });

    await recordAuditLog({
      salonId: admin.salonId,
      actorUserId: admin.id,
      action: input.id ? "service.updated" : "service.created",
      entityType: "service",
      entityId: service.id,
      metadata: { name: service.name, segment: service.segment },
    });

    revalidateTag("catalog", { expire: 0 });
    revalidatePath("/");
    revalidatePath("/services");
    revalidatePath("/book");

    return NextResponse.json({ service }, { status: input.id ? 200 : 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const admin = await requireApiAdmin("services:manage");
    const { id } = z.object({ id: z.string().min(1) }).parse(await request.json());

    const existing = await prisma.service.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Service", id);
    assertSalonOwnership(existing.salonId, admin.salonId, "Service");

    await prisma.service.update({
      where: { id },
      data: { isActive: false },
    });

    await recordAuditLog({
      salonId: admin.salonId,
      actorUserId: admin.id,
      action: "service.archived",
      entityType: "service",
      entityId: id,
    });

    revalidateTag("catalog", { expire: 0 });
    revalidatePath("/");
    revalidatePath("/services");
    revalidatePath("/book");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
