import "server-only";
import crypto from "node:crypto";
import {
  AppointmentStatus,
  DiscountType,
  NotificationType,
  PaymentMode,
  PaymentProvider,
  PaymentStatus,
  PaymentType,
  Prisma,
  UserRoleType,
} from "@/generated/prisma/client";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { formatDateInZone, formatTimeInZone } from "@/lib/format";
import {
  getAllowedSegments,
  type GenderSegmentType,
  type SalonBusinessTypeValue,
} from "@/lib/gender";
import { prisma } from "@/server/db/prisma";
import { assertSalonOwnership, resolveSalonForRequest } from "@/server/tenant/resolve-salon";
import { recordAuditLog } from "./audit.service";
import { dispatchAppointmentNotification } from "./notification.service";
import {
  computeAvailableSlots,
  getDayOfWeekInZone,
  parseBusinessHours,
  zonedDateTimeToUtc,
} from "./slot-engine";

function generateBookingCode(): string {
  const datePart = new Date().toISOString().slice(2, 10).replaceAll("-", "");
  const rand = crypto.randomInt(1000, 9999);
  return `SLN-${datePart}-${rand}`;
}

function generateReceiptNumber(): string {
  return `RCPT-${Date.now().toString(36).toUpperCase()}-${crypto.randomInt(100, 999)}`;
}

function getDateStrInZone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export async function createTransactionalBooking(params: {
  salonId?: string;
  segment?: GenderSegmentType;
  actorUserId: string | null;
  serviceIds: string[];
  staffId?: string;
  startAtIso: string;
  customerName: string;
  customerEmail?: string;
  customerPhone: string;
  notes?: string;
  couponCode?: string;
  paymentMode: PaymentMode;
}) {
  const salon = await resolveSalonForRequest(params.salonId ? { salonId: params.salonId } : undefined);
  if (!salon) throw new NotFoundError("Salon");

  if (params.paymentMode === PaymentMode.PAY_AT_SALON && !salon.allowPayAtSalon) {
    throw new ValidationError("Pay at Salon is currently disabled");
  }
  if (params.paymentMode === PaymentMode.ONLINE_ADVANCE && !salon.allowAdvancePayment) {
    throw new ValidationError("Advance payment option is currently disabled");
  }

  const startAt = new Date(params.startAtIso);
  if (Number.isNaN(startAt.getTime()) || startAt.getTime() <= Date.now()) {
    throw new ValidationError("Select a valid future appointment time");
  }

  const dateStr = getDateStrInZone(startAt, salon.timezone);
  const dayOfWeek = getDayOfWeekInZone(dateStr, salon.timezone);
  const hoursMap = parseBusinessHours(salon.businessHours);
  const salonHours = hoursMap[String(dayOfWeek)];

  const result = await prisma.$transaction(
    async (tx) => {
      // 1. Load & verify services + enforce GenderSegment & BusinessType
      const services = await tx.service.findMany({
        where: {
          id: { in: params.serviceIds },
          salonId: salon.id,
          isActive: true,
          category: { isActive: true },
        },
        include: { category: true },
      });
      if (services.length !== params.serviceIds.length || services.length === 0) {
        throw new ValidationError("Selected services are unavailable");
      }

      const segmentSet = new Set(services.map((s) => s.segment));
      if (segmentSet.size !== 1) {
        throw new ValidationError("Men's and Women's services cannot be booked together");
      }
      const bookingSegment = services[0].segment as GenderSegmentType;

      if (params.segment && params.segment !== bookingSegment) {
        throw new ValidationError("Selected services do not match the selected category");
      }

      const freshSalon = await tx.salon.findUnique({
        where: { id: salon.id },
        select: {
          businessType: true,
          genderExperiences: { select: { segment: true, isEnabled: true } },
        },
      });
      const allowedSegments = getAllowedSegments(
        (freshSalon?.businessType ?? salon.businessType) as SalonBusinessTypeValue,
        freshSalon?.genderExperiences ?? salon.genderExperiences,
      );
      if (!allowedSegments.includes(bookingSegment)) {
        throw new ValidationError(
          `${bookingSegment === "MEN" ? "Men's" : "Women's"} bookings are currently disabled for this salon`,
        );
      }

      const totalDurationMin = services.reduce((s, item) => s + item.durationMin, 0);
      const maxServiceBuffer = services.reduce((m, item) => Math.max(m, item.bufferAfterMin), 0);
      const bufferAfterMin = Math.max(salon.bookingBufferMin, maxServiceBuffer);

      const endAt = new Date(startAt.getTime() + totalDurationMin * 60_000);
      const bufferEndAt = new Date(endAt.getTime() + bufferAfterMin * 60_000);

      // 2. Determine candidate staff filtered strictly by salon & bookingSegment, then lock rows
      const candidateStaff = await tx.staff.findMany({
        where: {
          salonId: salon.id,
          segment: bookingSegment,
          isActive: true,
          ...(params.staffId ? { id: params.staffId } : {}),
          AND: params.serviceIds.map((svcId) => ({
            services: { some: { serviceId: svcId } },
          })),
        },
        orderBy: { sortOrder: "asc" },
        select: { id: true, name: true, title: true, rating: true, avatarUrl: true },
      });

      if (candidateStaff.length === 0) {
        throw new ValidationError("No qualified stylist is available for the selected services");
      }

      const staffIds = candidateStaff.map((s) => s.id);
      // Acquire row-level lock on candidate staff rows in deterministic ID order to prevent race conditions
      await tx.$executeRaw`
        SELECT id FROM staff WHERE id IN (${Prisma.join(staffIds)}) ORDER BY id FOR UPDATE
      `;

      // 3. Expire stale pending payment locks for candidate staff
      await tx.appointment.updateMany({
        where: {
          staffId: { in: staffIds },
          status: AppointmentStatus.PENDING_PAYMENT,
          paymentExpiresAt: { lt: new Date() },
        },
        data: {
          status: AppointmentStatus.CANCELLED,
          cancelledAt: new Date(),
          cancellationReason: "Payment session expired",
        },
      });

      const dayStartUtc = zonedDateTimeToUtc(dateStr, "00:00", salon.timezone);
      const dayEndUtc = zonedDateTimeToUtc(dateStr, "23:59", salon.timezone);

      // 4. Recompute availability strictly inside transaction
      const staffFull = await tx.staff.findMany({
        where: { id: { in: staffIds } },
        include: {
          schedules: { where: { dayOfWeek } },
          breaks: { where: { isActive: true, OR: [{ dayOfWeek: null }, { dayOfWeek }] } },
          leaves: {
            where: { startDate: { lte: dayEndUtc }, endDate: { gte: dayStartUtc } },
          },
          appointments: {
            where: {
              status: {
                in: [
                  AppointmentStatus.PENDING_PAYMENT,
                  AppointmentStatus.CONFIRMED,
                  AppointmentStatus.CHECKED_IN,
                ],
              },
              startAt: { lt: bufferEndAt },
              bufferEndAt: { gt: startAt },
            },
            select: { startAt: true, bufferEndAt: true },
          },
        },
      });

      const slots = computeAvailableSlots({
        dateStr,
        timeZone: salon.timezone,
        salonHours,
        slotIntervalMin: salon.slotIntervalMin,
        serviceDurationMin: totalDurationMin,
        bufferAfterMin,
        advanceBookingDays: salon.advanceBookingDays,
        candidates: staffFull.map((s) => ({
          staffId: s.id,
          staffName: s.name,
          staffTitle: s.title,
          rating: s.rating,
          avatarUrl: s.avatarUrl,
          schedule: s.schedules[0] ?? null,
          breaks: s.breaks.map((b) => ({ startTime: b.startTime, endTime: b.endTime })),
          leaves: s.leaves.map((l) => ({ startDate: l.startDate, endDate: l.endDate })),
          bookedIntervals: s.appointments,
        })),
      });

      const matchedSlot = slots.find((s) => new Date(s.startAtIso).getTime() === startAt.getTime());
      if (!matchedSlot) {
        throw new ConflictError("Selected time slot is no longer available. Please pick another.");
      }

      const assignedStaffId = params.staffId
        ? matchedSlot.availableStaffIds.includes(params.staffId)
          ? params.staffId
          : null
        : matchedSlot.recommendedStaffId;

      if (!assignedStaffId) {
        throw new ConflictError("Preferred stylist is not available at this time.");
      }

      // 5. Resolve or create customer user record
      let customerId = params.actorUserId;
      if (!customerId) {
        const cleanEmail = params.customerEmail?.trim().toLowerCase() || null;
        const cleanPhone = params.customerPhone.trim();
        let user = await tx.user.findFirst({
          where: {
            OR: [
              ...(cleanEmail ? [{ email: cleanEmail }] : []),
              { phone: cleanPhone },
            ],
          },
        });
        if (!user) {
          user = await tx.user.create({
            data: {
              name: params.customerName.trim(),
              email: cleanEmail,
              phone: cleanPhone,
              roleType: UserRoleType.CUSTOMER,
              customerProfile: { create: {} },
            },
          });
        }
        customerId = user.id;
      }

      // 6. Calculate pricing & validate optional coupon atomically
      const subtotalPaise = services.reduce(
        (sum, svc) => sum + (svc.discountPricePaise ?? svc.pricePaise),
        0,
      );
      let discountPaise = 0;
      let couponId: string | null = null;

      if (params.couponCode?.trim()) {
        const code = params.couponCode.trim().toUpperCase();
        const coupon = await tx.coupon.findUnique({
          where: { salonId_code: { salonId: salon.id, code } },
        });
        const now = new Date();
        if (
          !coupon ||
          !coupon.isActive ||
          (coupon.startsAt && coupon.startsAt > now) ||
          (coupon.endsAt && coupon.endsAt < now) ||
          (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit)
        ) {
          throw new ValidationError("Coupon code is invalid or expired");
        }
        if (coupon.segment !== bookingSegment) {
          throw new ValidationError(
            `Coupon ${code} is only valid for ${coupon.segment === "MEN" ? "Men's" : "Women's"} bookings`,
          );
        }
        if (subtotalPaise < coupon.minOrderPaise) {
          throw new ValidationError(
            `Minimum order of ₹${Math.round(coupon.minOrderPaise / 100)} required for ${code}`,
          );
        }
        discountPaise =
          coupon.discountType === DiscountType.PERCENT
            ? Math.round((subtotalPaise * coupon.discountValue) / 100)
            : coupon.discountValue;
        if (coupon.maxDiscountPaise) {
          discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
        }
        discountPaise = Math.min(discountPaise, subtotalPaise);
        couponId = coupon.id;

        await tx.coupon.update({
          where: { id: coupon.id },
          data: { usedCount: { increment: 1 } },
        });
      }

      const totalPaise = Math.max(0, subtotalPaise - discountPaise);
      const isOnline = params.paymentMode !== PaymentMode.PAY_AT_SALON;
      const payableNowPaise =
        params.paymentMode === PaymentMode.ONLINE_FULL
          ? totalPaise
          : params.paymentMode === PaymentMode.ONLINE_ADVANCE
            ? Math.max(100, Math.round((totalPaise * salon.advancePaymentPercent) / 100))
            : 0;

      const appointment = await tx.appointment.create({
        data: {
          bookingCode: generateBookingCode(),
          salonId: salon.id,
          segment: bookingSegment,
          customerId,
          staffId: assignedStaffId,
          couponId,
          customerName: params.customerName.trim(),
          customerEmail: params.customerEmail?.trim().toLowerCase() || null,
          customerPhone: params.customerPhone.trim(),
          notes: params.notes?.trim() || null,
          startAt,
          endAt,
          bufferEndAt,
          timezone: salon.timezone,
          status: isOnline ? AppointmentStatus.PENDING_PAYMENT : AppointmentStatus.CONFIRMED,
          paymentMode: params.paymentMode,
          paymentExpiresAt: isOnline ? new Date(Date.now() + 15 * 60_000) : null,
          subtotalPaise,
          discountPaise,
          totalPaise,
          amountPaidPaise: 0,
          amountDuePaise: totalPaise,
          services: {
            create: services.map((svc) => ({
              serviceId: svc.id,
              serviceName: svc.name,
              durationMin: svc.durationMin,
              pricePaise: svc.pricePaise,
              discountPricePaise: svc.discountPricePaise,
            })),
          },
          ...(params.paymentMode === PaymentMode.PAY_AT_SALON
            ? {
                payments: {
                  create: {
                    provider: PaymentProvider.SALON_CASH,
                    paymentType: PaymentType.FULL,
                    status: PaymentStatus.PENDING,
                    amountPaise: totalPaise,
                    currency: salon.currency,
                    receiptNumber: generateReceiptNumber(),
                  },
                },
              }
            : {}),
        },
        include: {
          staff: true,
          services: true,
          payments: true,
          salon: true,
        },
      });

      return { appointment, payableNowPaise };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  ).catch((error: unknown) => {
    const code = (error as { code?: string; message?: string }).code;
    const msg = (error as { message?: string }).message ?? "";
    if (
      code === "P2004" ||
      code === "P2034" ||
      msg.includes("appointments_no_overlapping_staff_slots")
    ) {
      throw new ConflictError("This time slot was just reserved. Please select another slot.");
    }
    throw error;
  });

  if (result.appointment.status === AppointmentStatus.CONFIRMED) {
    const dateLabel = formatDateInZone(result.appointment.startAt, salon.timezone);
    const timeLabel = formatTimeInZone(result.appointment.startAt, salon.timezone);
    await dispatchAppointmentNotification({
      salonId: salon.id,
      userId: result.appointment.customerId,
      appointmentId: result.appointment.id,
      type: NotificationType.BOOKING_CONFIRMED,
      title: `Booking Confirmed — ${result.appointment.bookingCode}`,
      body: `Scheduled with ${result.appointment.staff.name} on ${dateLabel} at ${timeLabel}.`,
      email: result.appointment.customerEmail,
      phone: result.appointment.customerPhone,
    });
  }

  await recordAuditLog({
    salonId: salon.id,
    actorUserId: params.actorUserId ?? result.appointment.customerId,
    action: "booking.created",
    entityType: "appointment",
    entityId: result.appointment.id,
    metadata: {
      bookingCode: result.appointment.bookingCode,
      paymentMode: params.paymentMode,
      segment: result.appointment.segment,
    },
  });

  return result;
}

export async function cancelCustomerAppointment(params: {
  appointmentId: string;
  actorUserId: string;
  isAdmin?: boolean;
  adminSalonId?: string;
  reason?: string;
}) {
  const appt = await prisma.appointment.findUnique({
    where: { id: params.appointmentId },
    include: { salon: true, staff: true },
  });
  if (!appt) throw new NotFoundError("Appointment", params.appointmentId);

  if (params.isAdmin && params.adminSalonId) {
    assertSalonOwnership(appt.salonId, params.adminSalonId, "Appointment");
  }
  if (!params.isAdmin && appt.customerId !== params.actorUserId) {
    throw new ForbiddenError("You can only cancel your own appointments");
  }

  if (
    appt.status === AppointmentStatus.CANCELLED ||
    appt.status === AppointmentStatus.COMPLETED
  ) {
    throw new ValidationError(`Cannot cancel an appointment with status ${appt.status}`);
  }

  if (!params.isAdmin) {
    const hoursUntil = (appt.startAt.getTime() - Date.now()) / (1000 * 60 * 60);
    if (hoursUntil < appt.salon.minCancelHours) {
      throw new ValidationError(
        `Cancellations require at least ${appt.salon.minCancelHours} hours notice before start time`,
      );
    }
  }

  const updated = await prisma.appointment.update({
    where: { id: appt.id },
    data: {
      status: AppointmentStatus.CANCELLED,
      cancelledAt: new Date(),
      cancellationReason: params.reason?.trim() || "Cancelled by user",
    },
  });

  await dispatchAppointmentNotification({
    salonId: appt.salonId,
    userId: appt.customerId,
    appointmentId: appt.id,
    type: NotificationType.BOOKING_CANCELLED,
    title: `Appointment Cancelled — ${appt.bookingCode}`,
    body: `Your appointment with ${appt.staff.name} has been cancelled.`,
    email: appt.customerEmail,
    phone: appt.customerPhone,
  });

  await recordAuditLog({
    salonId: appt.salonId,
    actorUserId: params.actorUserId,
    action: "booking.cancelled",
    entityType: "appointment",
    entityId: appt.id,
    metadata: { reason: params.reason ?? null },
  });

  return updated;
}

export async function rescheduleAppointment(params: {
  appointmentId: string;
  actorUserId: string;
  isAdmin?: boolean;
  adminSalonId?: string;
  startAtIso: string;
  staffId?: string;
}) {
  const appt = await prisma.appointment.findUnique({
    where: { id: params.appointmentId },
    include: { salon: true, services: true, staff: true },
  });
  if (!appt) throw new NotFoundError("Appointment", params.appointmentId);

  if (params.isAdmin && params.adminSalonId) {
    assertSalonOwnership(appt.salonId, params.adminSalonId, "Appointment");
  }
  if (!params.isAdmin && appt.customerId !== params.actorUserId) {
    throw new ForbiddenError("You can only reschedule your own appointments");
  }

  if (
    appt.status !== AppointmentStatus.CONFIRMED &&
    appt.status !== AppointmentStatus.PENDING_PAYMENT
  ) {
    throw new ValidationError("Only upcoming confirmed appointments can be rescheduled");
  }

  const newStart = new Date(params.startAtIso);
  if (Number.isNaN(newStart.getTime()) || newStart.getTime() <= Date.now()) {
    throw new ValidationError("Select a valid future date and time");
  }

  const totalDuration = appt.services.reduce((s, item) => s + item.durationMin, 0);
  const newEnd = new Date(newStart.getTime() + totalDuration * 60_000);
  const newBufferEnd = new Date(newEnd.getTime() + appt.salon.bookingBufferMin * 60_000);
  const targetStaffId = params.staffId ?? appt.staffId;
  const dateStr = getDateStrInZone(newStart, appt.timezone);
  const dayOfWeek = getDayOfWeekInZone(dateStr, appt.timezone);
  const hoursMap = parseBusinessHours(appt.salon.businessHours);

  const updated = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT id FROM staff WHERE id = ${targetStaffId} FOR UPDATE`;

      const staffRow = await tx.staff.findFirst({
        where: {
          id: targetStaffId,
          salonId: appt.salonId,
          segment: appt.segment,
          isActive: true,
        },
        include: {
          schedules: { where: { dayOfWeek } },
          breaks: { where: { isActive: true, OR: [{ dayOfWeek: null }, { dayOfWeek }] } },
          leaves: {
            where: { startDate: { lte: newBufferEnd }, endDate: { gte: newStart } },
          },
          appointments: {
            where: {
              id: { not: appt.id },
              status: {
                in: [
                  AppointmentStatus.PENDING_PAYMENT,
                  AppointmentStatus.CONFIRMED,
                  AppointmentStatus.CHECKED_IN,
                ],
              },
              startAt: { lt: newBufferEnd },
              bufferEndAt: { gt: newStart },
            },
            select: { startAt: true, bufferEndAt: true },
          },
        },
      });
      if (!staffRow) throw new NotFoundError("Staff", targetStaffId);

      const slots = computeAvailableSlots({
        dateStr,
        timeZone: appt.timezone,
        salonHours: hoursMap[String(dayOfWeek)],
        slotIntervalMin: appt.salon.slotIntervalMin,
        serviceDurationMin: totalDuration,
        bufferAfterMin: appt.salon.bookingBufferMin,
        advanceBookingDays: appt.salon.advanceBookingDays,
        candidates: [
          {
            staffId: staffRow.id,
            staffName: staffRow.name,
            staffTitle: staffRow.title,
            rating: staffRow.rating,
            avatarUrl: staffRow.avatarUrl,
            schedule: staffRow.schedules[0] ?? null,
            breaks: staffRow.breaks.map((b) => ({ startTime: b.startTime, endTime: b.endTime })),
            leaves: staffRow.leaves.map((l) => ({ startDate: l.startDate, endDate: l.endDate })),
            bookedIntervals: staffRow.appointments,
          },
        ],
      });

      const ok = slots.some((s) => new Date(s.startAtIso).getTime() === newStart.getTime());
      if (!ok) {
        throw new ConflictError("Selected reschedule slot is unavailable");
      }

      return tx.appointment.update({
        where: { id: appt.id },
        data: {
          staffId: targetStaffId,
          startAt: newStart,
          endAt: newEnd,
          bufferEndAt: newBufferEnd,
          rescheduledFromId: appt.id,
        },
        include: { staff: true },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  await dispatchAppointmentNotification({
    salonId: appt.salonId,
    userId: appt.customerId,
    appointmentId: appt.id,
    type: NotificationType.BOOKING_RESCHEDULED,
    title: `Appointment Rescheduled — ${appt.bookingCode}`,
    body: `Moved to ${formatDateInZone(newStart, appt.timezone)} at ${formatTimeInZone(newStart, appt.timezone)} with ${updated.staff.name}.`,
    email: appt.customerEmail,
    phone: appt.customerPhone,
  });

  await recordAuditLog({
    salonId: appt.salonId,
    actorUserId: params.actorUserId,
    action: "booking.rescheduled",
    entityType: "appointment",
    entityId: appt.id,
    metadata: { startAtIso: newStart.toISOString(), staffId: targetStaffId },
  });

  return updated;
}
