import "server-only";
import crypto from "node:crypto";
import {
  AppointmentStatus,
  NotificationType,
  PaymentMode,
  PaymentProvider,
  PaymentStatus,
  PaymentType,
  Prisma,
  RefundStatus,
} from "@/generated/prisma/client";
import {
  ConflictError,
  NotFoundError,
  ServiceUnavailableError,
  UnauthorizedError,
  ValidationError,
} from "@/lib/errors";
import { formatDateInZone, formatTimeInZone } from "@/lib/format";
import { prisma } from "@/server/db/prisma";
import { getRazorpayClient } from "@/server/integrations/razorpay";
import { assertSalonOwnership } from "@/server/tenant/resolve-salon";
import { recordAuditLog } from "./audit.service";
import { getEffectiveRazorpayConfig } from "./integration-config.service";
import { dispatchAppointmentNotification } from "./notification.service";
import {
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from "./payment-crypto";

export async function createRazorpayOrderForAppointment(appointmentId: string) {
  const appt = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: { salon: true, payments: true },
  });
  if (!appt) throw new NotFoundError("Appointment", appointmentId);

  if (appt.paymentMode === PaymentMode.PAY_AT_SALON) {
    throw new ValidationError("This appointment is set to Pay at Salon");
  }
  if (appt.status === AppointmentStatus.CANCELLED) {
    throw new ValidationError("Cannot pay for a cancelled appointment");
  }
  if (appt.paymentExpiresAt && appt.paymentExpiresAt < new Date()) {
    throw new ConflictError("Payment session expired. Please pick a slot again.");
  }

  const amountPaise =
    appt.paymentMode === PaymentMode.ONLINE_FULL
      ? appt.totalPaise - appt.amountPaidPaise
      : Math.max(100, Math.round((appt.totalPaise * appt.salon.advancePaymentPercent) / 100));

  if (amountPaise <= 0) {
    throw new ValidationError("No remaining amount due for this booking");
  }

  const { client, keyId } = await getRazorpayClient(appt.salonId);
  const receiptNumber = `RCPT-${appt.bookingCode}-${crypto.randomInt(100, 999)}`;

  const order = await client.orders.create({
    amount: amountPaise,
    currency: appt.salon.currency,
    receipt: receiptNumber,
    notes: {
      appointmentId: appt.id,
      bookingCode: appt.bookingCode,
    },
  });

  await prisma.payment.create({
    data: {
      appointmentId: appt.id,
      provider: PaymentProvider.RAZORPAY,
      paymentType:
        appt.paymentMode === PaymentMode.ONLINE_ADVANCE ? PaymentType.ADVANCE : PaymentType.FULL,
      status: PaymentStatus.CREATED,
      amountPaise,
      currency: appt.salon.currency,
      razorpayOrderId: order.id,
      receiptNumber,
    },
  });

  return {
    keyId,
    orderId: order.id,
    amountPaise,
    currency: appt.salon.currency,
    bookingCode: appt.bookingCode,
    customerName: appt.customerName,
    customerEmail: appt.customerEmail ?? "",
    customerPhone: appt.customerPhone,
    salonName: appt.salon.name,
  };
}

async function finalizeCapturedPayment(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string;
  rawPayload?: Prisma.InputJsonValue;
}) {
  const payment = await prisma.payment.findUnique({
    where: { razorpayOrderId: params.razorpayOrderId },
    include: {
      appointment: {
        include: { staff: true, salon: true },
      },
    },
  });
  if (!payment) throw new NotFoundError("Payment order", params.razorpayOrderId);

  if (payment.status === PaymentStatus.CAPTURED) {
    return payment.appointment;
  }

  const appt = payment.appointment;
  const newPaid = appt.amountPaidPaise + payment.amountPaise;
  const newDue = Math.max(0, appt.totalPaise - newPaid);

  const updatedAppt = await prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.CAPTURED,
        razorpayPaymentId: params.razorpayPaymentId,
        razorpaySignature: params.razorpaySignature ?? payment.razorpaySignature,
        rawPayload: params.rawPayload ?? undefined,
        paidAt: new Date(),
      },
    });

    return tx.appointment.update({
      where: { id: appt.id },
      data: {
        status: AppointmentStatus.CONFIRMED,
        paymentExpiresAt: null,
        amountPaidPaise: newPaid,
        amountDuePaise: newDue,
      },
      include: { staff: true, salon: true },
    });
  });

  const dateLabel = formatDateInZone(updatedAppt.startAt, updatedAppt.timezone);
  const timeLabel = formatTimeInZone(updatedAppt.startAt, updatedAppt.timezone);

  await dispatchAppointmentNotification({
    salonId: updatedAppt.salonId,
    userId: updatedAppt.customerId,
    appointmentId: updatedAppt.id,
    type: NotificationType.PAYMENT_RECEIPT,
    title: `Booking & Payment Confirmed — ${updatedAppt.bookingCode}`,
    body: `Payment received (${payment.receiptNumber}). Appointment with ${updatedAppt.staff.name} on ${dateLabel} at ${timeLabel}.`,
    email: updatedAppt.customerEmail,
    phone: updatedAppt.customerPhone,
  });

  return updatedAppt;
}

export async function verifyAndConfirmRazorpayCheckout(params: {
  appointmentId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}) {
  const payment = await prisma.payment.findUnique({
    where: { razorpayOrderId: params.razorpayOrderId },
    include: { appointment: { select: { salonId: true } } },
  });
  if (!payment || payment.appointmentId !== params.appointmentId) {
    throw new NotFoundError("Payment record");
  }

  const { keySecret } = await getRazorpayClient(payment.appointment.salonId);

  const valid = verifyRazorpayCheckoutSignature(
    params.razorpayOrderId,
    params.razorpayPaymentId,
    params.razorpaySignature,
    keySecret,
  );

  if (!valid) {
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.FAILED,
        failureReason: "Invalid Razorpay payment signature",
      },
    });
    throw new UnauthorizedError("Payment signature verification failed");
  }

  const appointment = await finalizeCapturedPayment({
    razorpayOrderId: params.razorpayOrderId,
    razorpayPaymentId: params.razorpayPaymentId,
    razorpaySignature: params.razorpaySignature,
  });

  await recordAuditLog({
    salonId: appointment.salonId,
    actorUserId: appointment.customerId,
    action: "payment.verified",
    entityType: "appointment",
    entityId: appointment.id,
    metadata: {
      razorpayOrderId: params.razorpayOrderId,
      razorpayPaymentId: params.razorpayPaymentId,
    },
  });

  return appointment;
}

export async function recordAbandonedOrFailedPayment(params: {
  appointmentId: string;
  reason: string;
}) {
  const appt = await prisma.appointment.findUnique({ where: { id: params.appointmentId } });
  if (!appt) return;

  if (appt.status === AppointmentStatus.PENDING_PAYMENT) {
    await prisma.$transaction([
      prisma.payment.updateMany({
        where: { appointmentId: appt.id, status: PaymentStatus.CREATED },
        data: { status: PaymentStatus.FAILED, failureReason: params.reason },
      }),
      prisma.appointment.update({
        where: { id: appt.id },
        data: {
          status: AppointmentStatus.CANCELLED,
          cancelledAt: new Date(),
          cancellationReason: params.reason,
        },
      }),
    ]);
  }
}

export async function processRazorpayWebhook(params: {
  rawBody: string;
  signature: string;
  eventIdHeader?: string | null;
}) {
  const payload = JSON.parse(params.rawBody) as {
    event: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          error_description?: string;
        };
      };
    };
  };

  let targetSalonId: string | undefined;
  const orderIdHint = payload.payload?.payment?.entity?.order_id;
  if (orderIdHint) {
    const matched = await prisma.payment.findUnique({
      where: { razorpayOrderId: orderIdHint },
      select: { appointment: { select: { salonId: true } } },
    });
    targetSalonId = matched?.appointment.salonId;
  }

  const rzpConfig = await getEffectiveRazorpayConfig(targetSalonId);
  if (!rzpConfig.webhookSecret) {
    throw new ServiceUnavailableError(
      "RAZORPAY_WEBHOOK_SECRET is not configured",
      "RAZORPAY_WEBHOOK_NOT_CONFIGURED",
    );
  }

  if (!verifyRazorpayWebhookSignature(params.rawBody, params.signature, rzpConfig.webhookSecret)) {
    throw new UnauthorizedError("Invalid Razorpay webhook signature");
  }

  const eventId =
    params.eventIdHeader?.trim() ||
    crypto.createHash("sha256").update(params.rawBody).digest("hex");

  // Idempotent guard using unique constraint on event_id
  try {
    await prisma.paymentWebhookEvent.create({
      data: {
        provider: "razorpay",
        eventId,
        eventType: payload.event,
        payload: payload as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "P2002") {
      return { duplicate: true, eventId };
    }
    throw err;
  }

  const paymentEntity = payload.payload?.payment?.entity;
  if (payload.event === "payment.captured" && paymentEntity?.order_id && paymentEntity?.id) {
    await finalizeCapturedPayment({
      razorpayOrderId: paymentEntity.order_id,
      razorpayPaymentId: paymentEntity.id,
      rawPayload: payload as Prisma.InputJsonValue,
    }).catch(() => undefined);
  } else if (payload.event === "payment.failed" && paymentEntity?.order_id) {
    const payment = await prisma.payment.findUnique({
      where: { razorpayOrderId: paymentEntity.order_id },
    });
    if (payment && payment.status === PaymentStatus.CREATED) {
      await recordAbandonedOrFailedPayment({
        appointmentId: payment.appointmentId,
        reason: paymentEntity.error_description || "Payment failed at Razorpay",
      });
    }
  }

  return { duplicate: false, eventId };
}

export async function issuePaymentRefund(params: {
  paymentId: string;
  actorUserId: string;
  adminSalonId?: string;
  amountPaise?: number;
  reason: string;
}) {
  const payment = await prisma.payment.findUnique({
    where: { id: params.paymentId },
    include: { appointment: true, refunds: true },
  });
  if (!payment) throw new NotFoundError("Payment", params.paymentId);
  if (params.adminSalonId) {
    assertSalonOwnership(payment.appointment.salonId, params.adminSalonId, "Payment");
  }
  if (payment.status !== PaymentStatus.CAPTURED && payment.status !== PaymentStatus.PARTIALLY_REFUNDED) {
    throw new ValidationError("Only captured payments can be refunded");
  }

  const alreadyRefunded = payment.refunds
    .filter((r) => r.status === RefundStatus.PROCESSED)
    .reduce((sum, r) => sum + r.amountPaise, 0);
  const maxRefundable = payment.amountPaise - alreadyRefunded;
  const refundAmount = params.amountPaise ?? maxRefundable;

  if (refundAmount <= 0 || refundAmount > maxRefundable) {
    throw new ValidationError(`Refund amount must be between ₹1 and ₹${maxRefundable / 100}`);
  }

  let razorpayRefundId: string | null = null;
  if (payment.provider === PaymentProvider.RAZORPAY && payment.razorpayPaymentId) {
    const { client } = await getRazorpayClient(payment.appointment.salonId);
    const rzpRefund = await client.payments.refund(payment.razorpayPaymentId, {
      amount: refundAmount,
      notes: { reason: params.reason },
    });
    razorpayRefundId = rzpRefund.id;
  }

  const newStatus =
    refundAmount + alreadyRefunded >= payment.amountPaise
      ? PaymentStatus.REFUNDED
      : PaymentStatus.PARTIALLY_REFUNDED;

  const refund = await prisma.$transaction(async (tx) => {
    const created = await tx.refund.create({
      data: {
        paymentId: payment.id,
        appointmentId: payment.appointmentId,
        processedById: params.actorUserId,
        amountPaise: refundAmount,
        reason: params.reason,
        razorpayRefundId,
        status: RefundStatus.PROCESSED,
      },
    });

    await tx.payment.update({
      where: { id: payment.id },
      data: { status: newStatus },
    });

    await tx.appointment.update({
      where: { id: payment.appointmentId },
      data: {
        amountPaidPaise: Math.max(0, payment.appointment.amountPaidPaise - refundAmount),
      },
    });

    return created;
  });

  await recordAuditLog({
    salonId: payment.appointment.salonId,
    actorUserId: params.actorUserId,
    action: "payment.refunded",
    entityType: "refund",
    entityId: refund.id,
    metadata: { paymentId: payment.id, amountPaise: refundAmount, reason: params.reason },
  });

  return refund;
}
