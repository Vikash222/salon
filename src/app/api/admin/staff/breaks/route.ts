import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, NotFoundError } from "@/lib/errors";
import { staffBreakSchema } from "@/lib/validations/admin";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { assertSalonOwnership } from "@/server/tenant/resolve-salon";

export async function POST(request: NextRequest) {
  try {
    const admin = await requireApiAdmin("staff:manage");
    const input = staffBreakSchema.parse(await request.json());

    const staff = await prisma.staff.findUnique({ where: { id: input.staffId } });
    if (!staff) throw new NotFoundError("Staff member", input.staffId);
    assertSalonOwnership(staff.salonId, admin.salonId, "Staff member");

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
    const admin = await requireApiAdmin("staff:manage");
    const { id } = z.object({ id: z.string().min(1) }).parse(await request.json());
    const existing = await prisma.staffBreak.findUnique({
      where: { id },
      include: { staff: { select: { salonId: true } } },
    });
    if (!existing) throw new NotFoundError("Break", id);
    assertSalonOwnership(existing.staff.salonId, admin.salonId, "Staff break");

    await prisma.staffBreak.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
