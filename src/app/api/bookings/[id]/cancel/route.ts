import { NextRequest, NextResponse } from "next/server";
import { UserRoleType } from "@/generated/prisma/client";
import { handleApiError } from "@/lib/errors";
import { cancelBookingSchema } from "@/lib/validations/booking";
import { requireApiAuth } from "@/server/auth/guards";
import { cancelCustomerAppointment } from "@/server/services/booking.service";

export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireApiAuth();
    const { id } = await ctx.params;
    const body = await request.json().catch(() => ({}));
    const { reason } = cancelBookingSchema.parse(body);

    const updated = await cancelCustomerAppointment({
      appointmentId: id,
      actorUserId: user.id,
      isAdmin: user.roleType === UserRoleType.ADMIN,
      adminSalonId: user.salonId ?? undefined,
      reason,
    });

    return NextResponse.json({ appointment: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
