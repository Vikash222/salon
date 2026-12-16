import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireApiAuth } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export async function GET() {
  try {
    const user = await requireApiAuth();
    const notifications = await prisma.notification.findMany({
      where: { userId: user.id, channel: "IN_APP" },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    return NextResponse.json({ notifications });
  } catch (error) {
    return handleApiError(error);
  }
}

const markSchema = z.object({ id: z.string().optional(), markAll: z.boolean().optional() });

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireApiAuth();
    const { id, markAll } = markSchema.parse(await request.json());

    if (markAll) {
      await prisma.notification.updateMany({
        where: { userId: user.id, readAt: null },
        data: { readAt: new Date() },
      });
    } else if (id) {
      await prisma.notification.updateMany({
        where: { id, userId: user.id },
        data: { readAt: new Date() },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
