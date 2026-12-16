import { NextRequest, NextResponse } from "next/server";
import { UserRoleType } from "@/generated/prisma/client";
import { handleApiError } from "@/lib/errors";
import { rescheduleBookingSchema } from "@/lib/validations/booking";
import { requireApiAuth } from "@/server/auth/guards";
import { rescheduleAppointment } from "@/server/services/booking.service";

export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireApiAuth();
    const { id } = await ctx.params;
    const input = rescheduleBookingSchema.parse(await request.json());

    const updated = await rescheduleAppointment({
      appointmentId: id,
      actorUserId: user.id,
      isAdmin: user.roleType === UserRoleType.ADMIN,
      adminSalonId: user.salonId ?? undefined,
      startAtIso: input.startAtIso,
      staffId: input.staffId,
    });

    return NextResponse.json({ appointment: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
