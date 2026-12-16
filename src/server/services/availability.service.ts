import "server-only";
import { AppointmentStatus } from "@/generated/prisma/client";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { prisma } from "@/server/db/prisma";
import {
  computeAvailableSlots,
  getDayOfWeekInZone,
  parseBusinessHours,
  zonedDateTimeToUtc,
  type ComputedSlot,
  type StaffAvailabilityInput,
} from "./slot-engine";

export async function expireStalePendingAppointments(salonId: string) {
  await prisma.appointment.updateMany({
    where: {
      salonId,
      status: AppointmentStatus.PENDING_PAYMENT,
      paymentExpiresAt: { lt: new Date() },
    },
    data: {
      status: AppointmentStatus.CANCELLED,
      cancelledAt: new Date(),
      cancellationReason: "Payment session expired",
    },
  });
}

export async function getSalonAvailability(params: {
  serviceIds: string[];
  dateStr: string;
  staffId?: string;
  excludeAppointmentId?: string;
}): Promise<{
  date: string;
  timeZone: string;
  totalDurationMin: number;
  bufferAfterMin: number;
  slots: ComputedSlot[];
}> {
  const salon = await prisma.salon.findUnique({ where: { slug: "main" } });
  if (!salon) throw new NotFoundError("Salon");

  await expireStalePendingAppointments(salon.id);

  const services = await prisma.service.findMany({
    where: {
      id: { in: params.serviceIds },
      salonId: salon.id,
      isActive: true,
    },
  });

  if (services.length !== params.serviceIds.length || services.length === 0) {
    throw new ValidationError("One or more selected services are unavailable");
  }

  const totalDurationMin = services.reduce((sum, s) => sum + s.durationMin, 0);
  const maxServiceBuffer = services.reduce((max, s) => Math.max(max, s.bufferAfterMin), 0);
  const bufferAfterMin = Math.max(salon.bookingBufferMin, maxServiceBuffer);

  const dayOfWeek = getDayOfWeekInZone(params.dateStr, salon.timezone);
  const hoursMap = parseBusinessHours(salon.businessHours);
  const salonHours = hoursMap[String(dayOfWeek)];

  const dayStartUtc = zonedDateTimeToUtc(params.dateStr, "00:00", salon.timezone);
  const dayEndUtc = zonedDateTimeToUtc(params.dateStr, "23:59", salon.timezone);

  const staffRows = await prisma.staff.findMany({
    where: {
      salonId: salon.id,
      isActive: true,
      ...(params.staffId ? { id: params.staffId } : {}),
      // Staff must support every selected service
      AND: params.serviceIds.map((svcId) => ({
        services: { some: { serviceId: svcId } },
      })),
    },
    include: {
      schedules: { where: { dayOfWeek } },
      breaks: {
        where: {
          isActive: true,
          OR: [{ dayOfWeek: null }, { dayOfWeek }],
        },
      },
      leaves: {
        where: {
          startDate: { lte: dayEndUtc },
          endDate: { gte: dayStartUtc },
        },
      },
      appointments: {
        where: {
          id: params.excludeAppointmentId ? { not: params.excludeAppointmentId } : undefined,
          status: {
            in: [
              AppointmentStatus.PENDING_PAYMENT,
              AppointmentStatus.CONFIRMED,
              AppointmentStatus.CHECKED_IN,
            ],
          },
          startAt: { lte: dayEndUtc },
          bufferEndAt: { gte: dayStartUtc },
        },
        select: { startAt: true, bufferEndAt: true },
      },
    },
    orderBy: { sortOrder: "asc" },
  });

  const candidates: StaffAvailabilityInput[] = staffRows.map((s) => ({
    staffId: s.id,
    staffName: s.name,
    staffTitle: s.title,
    rating: s.rating,
    avatarUrl: s.avatarUrl,
    schedule: s.schedules[0] ?? null,
    breaks: s.breaks.map((b) => ({ startTime: b.startTime, endTime: b.endTime })),
    leaves: s.leaves.map((l) => ({ startDate: l.startDate, endDate: l.endDate })),
    bookedIntervals: s.appointments,
  }));

  const slots = computeAvailableSlots({
    dateStr: params.dateStr,
    timeZone: salon.timezone,
    salonHours,
    slotIntervalMin: salon.slotIntervalMin,
    serviceDurationMin: totalDurationMin,
    bufferAfterMin,
    advanceBookingDays: salon.advanceBookingDays,
    candidates,
  });

  return {
    date: params.dateStr,
    timeZone: salon.timezone,
    totalDurationMin,
    bufferAfterMin,
    slots,
  };
}
