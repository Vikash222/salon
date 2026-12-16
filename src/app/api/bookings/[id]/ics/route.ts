import { NextRequest, NextResponse } from "next/server";
import { NotFoundError, handleApiError } from "@/lib/errors";
import { prisma } from "@/server/db/prisma";

function toIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const appt = await prisma.appointment.findUnique({
      where: { id },
      include: { salon: true, staff: true, services: true },
    });
    if (!appt) throw new NotFoundError("Appointment", id);

    const summary = `${appt.services.map((s) => s.serviceName).join(", ")} — ${appt.salon.name}`;
    const location = `${appt.salon.addressLine1}, ${appt.salon.city}`;
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Atelier Luxe Salon//Booking//EN",
      "BEGIN:VEVENT",
      `UID:${appt.bookingCode}@atelierluxe.salon`,
      `DTSTAMP:${toIcsUtc(new Date())}`,
      `DTSTART:${toIcsUtc(appt.startAt)}`,
      `DTEND:${toIcsUtc(appt.endAt)}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:Booking ${appt.bookingCode} with ${appt.staff.name}`,
      `LOCATION:${location}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    return new NextResponse(ics, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${appt.bookingCode}.ics"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
