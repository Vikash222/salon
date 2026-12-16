import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { GenderSegment } from "@/generated/prisma/client";
import { handleApiError, NotFoundError } from "@/lib/errors";
import { categoryUpsertSchema } from "@/lib/validations/admin";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { assertSalonOwnership } from "@/server/tenant/resolve-salon";

export async function GET() {
  try {
    const admin = await requireApiAdmin("services:manage");
    const categories = await prisma.serviceCategory.findMany({
      where: { salonId: admin.salonId },
      include: { _count: { select: { services: true } } },
      orderBy: [{ segment: "asc" }, { sortOrder: "asc" }],
    });
    return NextResponse.json({ categories });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireApiAdmin("services:manage");
    const input = categoryUpsertSchema.parse(await request.json());

    if (input.id) {
      const existing = await prisma.serviceCategory.findUnique({ where: { id: input.id } });
      if (!existing) throw new NotFoundError("Category", input.id);
      assertSalonOwnership(existing.salonId, admin.salonId, "Category");
    }

    const data = {
      salonId: admin.salonId,
      segment: input.segment as GenderSegment,
      name: input.name,
      slug: input.slug,
      description: input.description || null,
      imageUrl: input.imageUrl || "/images/salon/service-hair.png",
      sortOrder: input.sortOrder,
      isActive: input.isActive,
    };

    const category = input.id
      ? await prisma.serviceCategory.update({ where: { id: input.id }, data })
      : await prisma.serviceCategory.create({ data });

    revalidateTag("catalog", { expire: 0 });
    revalidatePath("/");
    revalidatePath("/services");
    revalidatePath("/book");
    return NextResponse.json({ category }, { status: input.id ? 200 : 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const admin = await requireApiAdmin("services:manage");
    const { id } = z.object({ id: z.string().min(1) }).parse(await request.json());
    const existing = await prisma.serviceCategory.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Category", id);
    assertSalonOwnership(existing.salonId, admin.salonId, "Category");

    await prisma.serviceCategory.update({ where: { id }, data: { isActive: false } });
    revalidateTag("catalog", { expire: 0 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
