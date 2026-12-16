import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, NotFoundError } from "@/lib/errors";
import { serviceUpsertSchema } from "@/lib/validations/admin";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";

export async function GET() {
  try {
    await requireApiAdmin("services:manage");
    const services = await prisma.service.findMany({
      include: { category: true, staffServices: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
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
    const salon = await prisma.salon.findUnique({ where: { slug: "main" } });
    if (!salon) throw new NotFoundError("Salon");

    const pricePaise = Math.round(input.priceInr * 100);
    const discountPricePaise = input.discountPriceInr
      ? Math.round(input.discountPriceInr * 100)
      : null;

    const payload = {
      salonId: salon.id,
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
      actorUserId: admin.id,
      action: input.id ? "service.updated" : "service.created",
      entityType: "service",
      entityId: service.id,
      metadata: { name: service.name },
    });

    revalidateTag("catalog", { expire: 0 });
    revalidatePath("/");
    revalidatePath("/services");

    return NextResponse.json({ service }, { status: input.id ? 200 : 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const admin = await requireApiAdmin("services:manage");
    const { id } = z.object({ id: z.string().min(1) }).parse(await request.json());

    await prisma.service.update({
      where: { id },
      data: { isActive: false },
    });

    await recordAuditLog({
      actorUserId: admin.id,
      action: "service.archived",
      entityType: "service",
      entityId: id,
    });

    revalidateTag("catalog", { expire: 0 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
