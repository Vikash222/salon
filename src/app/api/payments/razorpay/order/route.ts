import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { createRazorpayOrderForAppointment } from "@/server/services/payment.service";

const orderReqSchema = z.object({ appointmentId: z.string().min(1) });

export async function POST(request: NextRequest) {
  try {
    const { appointmentId } = orderReqSchema.parse(await request.json());
    const order = await createRazorpayOrderForAppointment(appointmentId);
    return NextResponse.json({ order });
  } catch (error) {
    return handleApiError(error);
  }
}
