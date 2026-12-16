import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { recordAbandonedOrFailedPayment } from "@/server/services/payment.service";

const failSchema = z.object({
  appointmentId: z.string().min(1),
  reason: z.string().max(300).default("Payment cancelled by user"),
});

export async function POST(request: NextRequest) {
  try {
    const input = failSchema.parse(await request.json());
    await recordAbandonedOrFailedPayment(input);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
