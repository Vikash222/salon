import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export async function GET() {
  try {
    await requireApiAdmin("reviews:manage");
    const reviews = await prisma.review.findMany({
      include: {
        service: { select: { name: true } },
        staff: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ reviews });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    await requireApiAdmin("reviews:manage");
    const { id, isPublished } = z
      .object({ id: z.string().min(1), isPublished: z.boolean() })
      .parse(await request.json());
    const review = await prisma.review.update({
      where: { id },
      data: { isPublished },
    });
    revalidateTag("catalog", { expire: 0 });
    revalidatePath("/");
    return NextResponse.json({ review });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireApiAdmin("reviews:manage");
    const { id } = z.object({ id: z.string().min(1) }).parse(await request.json());
    await prisma.review.delete({ where: { id } });
    revalidateTag("catalog", { expire: 0 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
