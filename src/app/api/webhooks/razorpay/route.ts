import { NextRequest, NextResponse } from "next/server";
import { handleApiError, UnauthorizedError } from "@/lib/errors";
import { processRazorpayWebhook } from "@/server/services/payment.service";

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-razorpay-signature");
    if (!signature) {
      throw new UnauthorizedError("Missing x-razorpay-signature header");
    }

    const result = await processRazorpayWebhook({
      rawBody,
      signature,
      eventIdHeader: request.headers.get("x-razorpay-event-id"),
    });

    return NextResponse.json({ received: true, ...result });
  } catch (error) {
    return handleApiError(error);
  }
}
