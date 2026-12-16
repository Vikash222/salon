import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { verifyRazorpaySchema } from "@/lib/validations/booking";
import { verifyAndConfirmRazorpayCheckout } from "@/server/services/payment.service";

export async function POST(request: NextRequest) {
  try {
    const input = verifyRazorpaySchema.parse(await request.json());
    const appointment = await verifyAndConfirmRazorpayCheckout(input);
    return NextResponse.json({
      verified: true,
      appointmentId: appointment.id,
      bookingCode: appointment.bookingCode,
      status: appointment.status,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
