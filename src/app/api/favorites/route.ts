import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireApiAuth } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

const toggleFavSchema = z.object({ serviceId: z.string().min(1) });

export async function GET() {
  try {
    const user = await requireApiAuth();
    const favorites = await prisma.favoriteService.findMany({
      where: { userId: user.id },
      include: { service: { include: { category: true } } },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ favorites });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireApiAuth();
    const { serviceId } = toggleFavSchema.parse(await request.json());

    const existing = await prisma.favoriteService.findUnique({
      where: { userId_serviceId: { userId: user.id, serviceId } },
    });

    if (existing) {
      await prisma.favoriteService.delete({
        where: { userId_serviceId: { userId: user.id, serviceId } },
      });
      return NextResponse.json({ favorited: false });
    }

    await prisma.favoriteService.create({
      data: { userId: user.id, serviceId },
    });
    return NextResponse.json({ favorited: true });
  } catch (error) {
    return handleApiError(error);
  }
}
