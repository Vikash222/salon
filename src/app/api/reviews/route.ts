import { NextRequest, NextResponse } from "next/server";
import { AppointmentStatus } from "@/generated/prisma/client";
import { handleApiError, NotFoundError } from "@/lib/errors";
import { reviewCreateSchema } from "@/lib/validations/booking";
import { requireApiAuth } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { resolveSalonForRequest } from "@/server/tenant/resolve-salon";

export async function POST(request: NextRequest) {
  try {
    const user = await requireApiAuth();
    const input = reviewCreateSchema.parse(await request.json());
    const salon = await resolveSalonForRequest();
    if (!salon) throw new NotFoundError("Salon");

    let isVerified = false;
    let serviceId = input.serviceId ?? null;
    let staffId = input.staffId ?? null;

    if (input.appointmentId) {
      const appt = await prisma.appointment.findUnique({
        where: { id: input.appointmentId },
        include: { services: true },
      });
      if (appt && appt.customerId === user.id && appt.salonId === salon.id && appt.status === AppointmentStatus.COMPLETED) {
        isVerified = true;
        serviceId = serviceId ?? appt.services[0]?.serviceId ?? null;
        staffId = staffId ?? appt.staffId;
      }
    }

    const review = await prisma.review.create({
      data: {
        salonId: salon.id,
        userId: user.id,
        appointmentId: input.appointmentId ?? null,
        serviceId,
        staffId,
        authorName: user.name,
        rating: input.rating,
        comment: input.comment,
        isVerified,
        isPublished: true,
      },
    });

    return NextResponse.json({ review }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
