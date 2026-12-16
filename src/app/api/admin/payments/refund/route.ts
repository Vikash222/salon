import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { refundCreateSchema } from "@/lib/validations/admin";
import { requireApiAdmin } from "@/server/auth/guards";
import { issuePaymentRefund } from "@/server/services/payment.service";

export async function POST(request: NextRequest) {
  try {
    const admin = await requireApiAdmin("payments:manage");
    const input = refundCreateSchema.parse(await request.json());

    const refund = await issuePaymentRefund({
      paymentId: input.paymentId,
      actorUserId: admin.id,
      adminSalonId: admin.salonId,
      amountPaise: input.amountInr ? Math.round(input.amountInr * 100) : undefined,
      reason: input.reason,
    });

    return NextResponse.json({ refund }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
