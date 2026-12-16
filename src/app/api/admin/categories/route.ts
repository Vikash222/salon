import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, NotFoundError } from "@/lib/errors";
import { categoryUpsertSchema } from "@/lib/validations/admin";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export async function GET() {
  try {
    await requireApiAdmin("services:manage");
    const categories = await prisma.serviceCategory.findMany({
      include: { _count: { select: { services: true } } },
      orderBy: { sortOrder: "asc" },
    });
    return NextResponse.json({ categories });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireApiAdmin("services:manage");
    const input = categoryUpsertSchema.parse(await request.json());
    const salon = await prisma.salon.findUnique({ where: { slug: "main" } });
    if (!salon) throw new NotFoundError("Salon");

    const data = {
      salonId: salon.id,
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
    revalidatePath("/services");
    return NextResponse.json({ category }, { status: input.id ? 200 : 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireApiAdmin("services:manage");
    const { id } = z.object({ id: z.string().min(1) }).parse(await request.json());
    await prisma.serviceCategory.update({ where: { id }, data: { isActive: false } });
    revalidateTag("catalog", { expire: 0 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
