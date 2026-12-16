import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { NotificationType } from "@/generated/prisma/client";
import { handleApiError, NotFoundError } from "@/lib/errors";
import { formatDateInZone, formatTimeInZone } from "@/lib/format";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { dispatchAppointmentNotification } from "@/server/services/notification.service";

export async function GET() {
  try {
    await requireApiAdmin("bookings:manage");
    const notifications = await prisma.notification.findMany({
      orderBy: { createdAt: "desc" },
      take: 80,
    });
    return NextResponse.json({ notifications });
  } catch (error) {
    return handleApiError(error);
  }
}

const remindSchema = z.object({ appointmentId: z.string().min(1) });

export async function POST(request: NextRequest) {
  try {
    await requireApiAdmin("bookings:manage");
    const { appointmentId } = remindSchema.parse(await request.json());
    const appt = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { staff: true },
    });
    if (!appt) throw new NotFoundError("Appointment", appointmentId);

    await dispatchAppointmentNotification({
      userId: appt.customerId,
      appointmentId: appt.id,
      type: NotificationType.REMINDER,
      title: `Appointment Reminder — ${appt.bookingCode}`,
      body: `We look forward to seeing you on ${formatDateInZone(appt.startAt, appt.timezone)} at ${formatTimeInZone(appt.startAt, appt.timezone)} with ${appt.staff.name}.`,
      email: appt.customerEmail,
      phone: appt.customerPhone,
    });

    return NextResponse.json({ sent: true });
  } catch (error) {
    return handleApiError(error);
  }
}
