import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { staffBreakSchema } from "@/lib/validations/admin";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export async function POST(request: NextRequest) {
  try {
    await requireApiAdmin("staff:manage");
    const input = staffBreakSchema.parse(await request.json());
    const item = await prisma.staffBreak.create({
      data: {
        staffId: input.staffId,
        dayOfWeek: input.dayOfWeek ?? null,
        label: input.label,
        startTime: input.startTime,
        endTime: input.endTime,
      },
    });
    return NextResponse.json({ breakItem: item }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireApiAdmin("staff:manage");
    const { id } = z.object({ id: z.string().min(1) }).parse(await request.json());
    await prisma.staffBreak.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
