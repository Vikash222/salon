import { NextRequest, NextResponse } from "next/server";
import { AppointmentStatus, PaymentProvider, PaymentStatus, PaymentType } from "@/generated/prisma/client";
import { handleApiError, NotFoundError, ValidationError } from "@/lib/errors";
import { adminAppointmentActionSchema } from "@/lib/validations/admin";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";
import { cancelCustomerAppointment, rescheduleAppointment } from "@/server/services/booking.service";
import { assertSalonOwnership } from "@/server/tenant/resolve-salon";

export async function PATCH(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireApiAdmin("bookings:manage");
    const { id } = await ctx.params;
    const input = adminAppointmentActionSchema.parse(await request.json());

    if (input.status === AppointmentStatus.CANCELLED) {
      const cancelled = await cancelCustomerAppointment({
        appointmentId: id,
        actorUserId: admin.id,
        isAdmin: true,
        adminSalonId: admin.salonId,
        reason: input.cancellationReason,
      });
      return NextResponse.json({ appointment: cancelled });
    }

    if (input.startAtIso) {
      const moved = await rescheduleAppointment({
        appointmentId: id,
        actorUserId: admin.id,
        isAdmin: true,
        adminSalonId: admin.salonId,
        startAtIso: input.startAtIso,
        staffId: input.staffId,
      });
      return NextResponse.json({ appointment: moved });
    }

    const existing = await prisma.appointment.findUnique({
      where: { id },
      include: { payments: true },
    });
    if (!existing) throw new NotFoundError("Appointment", id);
    assertSalonOwnership(existing.salonId, admin.salonId, "Appointment");

    if (input.staffId) {
      const targetStaff = await prisma.staff.findUnique({ where: { id: input.staffId } });
      if (!targetStaff) throw new NotFoundError("Staff member", input.staffId);
      assertSalonOwnership(targetStaff.salonId, admin.salonId, "Staff member");
      if (targetStaff.segment !== existing.segment) {
        throw new ValidationError(
          `Cannot assign a ${targetStaff.segment} specialist to a ${existing.segment} booking`,
        );
      }
    }

    if (input.markPaidAtSalon && existing.amountDuePaise > 0) {
      await prisma.$transaction(async (tx) => {
        const pendingSalonPayment = existing.payments.find(
          (p) => p.status === PaymentStatus.PENDING && p.provider !== PaymentProvider.RAZORPAY,
        );
        if (pendingSalonPayment) {
          await tx.payment.update({
            where: { id: pendingSalonPayment.id },
            data: {
              provider: (input.paidMethod as PaymentProvider) ?? PaymentProvider.SALON_CASH,
              status: PaymentStatus.CAPTURED,
              paidAt: new Date(),
            },
          });
        } else {
          await tx.payment.create({
            data: {
              appointmentId: existing.id,
              provider: (input.paidMethod as PaymentProvider) ?? PaymentProvider.SALON_CASH,
              paymentType: PaymentType.BALANCE,
              status: PaymentStatus.CAPTURED,
              amountPaise: existing.amountDuePaise,
              currency: "INR",
              receiptNumber: `RCPT-${existing.bookingCode}-BAL`,
              paidAt: new Date(),
            },
          });
        }
        await tx.appointment.update({
          where: { id: existing.id },
          data: {
            amountPaidPaise: existing.totalPaise,
            amountDuePaise: 0,
            status: input.status ?? existing.status,
          },
        });
      });

      await recordAuditLog({
        salonId: admin.salonId,
        actorUserId: admin.id,
        action: "payment.collected_at_salon",
        entityType: "appointment",
        entityId: id,
      });
    } else {
      await prisma.appointment.update({
        where: { id },
        data: {
          ...(input.status ? { status: input.status } : {}),
          ...(input.staffId ? { staffId: input.staffId } : {}),
        },
      });
    }

    await recordAuditLog({
      salonId: admin.salonId,
      actorUserId: admin.id,
      action: "appointment.updated",
      entityType: "appointment",
      entityId: id,
      metadata: { status: input.status ?? null, staffId: input.staffId ?? null },
    });

    const updated = await prisma.appointment.findUnique({
      where: { id },
      include: { staff: true, services: true, payments: true },
    });

    return NextResponse.json({ appointment: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
