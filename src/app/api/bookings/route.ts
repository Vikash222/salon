import { NextRequest, NextResponse } from "next/server";
import { PaymentMode } from "@/generated/prisma/client";
import { handleApiError } from "@/lib/errors";
import { createBookingSchema } from "@/lib/validations/booking";
import { requireApiAuth } from "@/server/auth/guards";
import { getSessionUser } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { getRazorpayClient } from "@/server/integrations/razorpay";
import { assertRateLimit } from "@/server/security/rate-limit";
import { createTransactionalBooking } from "@/server/services/booking.service";
import { createRazorpayOrderForAppointment } from "@/server/services/payment.service";
import { resolveSalonForRequestOrThrow } from "@/server/tenant/resolve-salon";

export async function GET() {
  try {
    const user = await requireApiAuth();
    const appointments = await prisma.appointment.findMany({
      where: { customerId: user.id },
      include: {
        staff: { select: { id: true, name: true, title: true, avatarUrl: true } },
        services: true,
        payments: { orderBy: { createdAt: "desc" } },
        review: true,
        salon: { select: { name: true, addressLine1: true, city: true, phone: true, minCancelHours: true } },
      },
      orderBy: { startAt: "desc" },
    });
    return NextResponse.json({ appointments });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const sessionUser = await getSessionUser();
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    assertRateLimit(`booking:create:${sessionUser?.id ?? ip}`, 15, 10 * 60 * 1000);

    const input = createBookingSchema.parse(await request.json());
    const salon = await resolveSalonForRequestOrThrow();

    // Fail fast if online payment selected without server Razorpay credentials for this salon
    if (input.paymentMode !== "PAY_AT_SALON") {
      await getRazorpayClient(salon.id);
    }

    const { appointment } = await createTransactionalBooking({
      salonId: salon.id,
      segment: input.segment,
      actorUserId: sessionUser?.id ?? null,
      serviceIds: input.serviceIds,
      staffId: input.staffId,
      startAtIso: input.startAtIso,
      customerName: input.customerName,
      customerEmail: input.customerEmail,
      customerPhone: input.customerPhone,
      notes: input.notes,
      couponCode: input.couponCode,
      paymentMode: input.paymentMode as PaymentMode,
    });

    if (input.paymentMode === "PAY_AT_SALON") {
      return NextResponse.json({
        appointmentId: appointment.id,
        bookingCode: appointment.bookingCode,
        requiresPayment: false,
      });
    }

    const razorpayOrder = await createRazorpayOrderForAppointment(appointment.id);
    return NextResponse.json(
      {
        appointmentId: appointment.id,
        bookingCode: appointment.bookingCode,
        requiresPayment: true,
        razorpayOrder,
      },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
