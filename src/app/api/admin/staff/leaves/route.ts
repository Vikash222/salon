import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { staffLeaveSchema } from "@/lib/validations/admin";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export async function POST(request: NextRequest) {
  try {
    await requireApiAdmin("staff:manage");
    const input = staffLeaveSchema.parse(await request.json());
    const leave = await prisma.staffLeave.create({
      data: {
        staffId: input.staffId,
        startDate: new Date(input.startDate),
        endDate: new Date(input.endDate),
        reason: input.reason || null,
        isFullDay: input.isFullDay,
      },
    });
    return NextResponse.json({ leave }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireApiAdmin("staff:manage");
    const { id } = z.object({ id: z.string().min(1) }).parse(await request.json());
    await prisma.staffLeave.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
