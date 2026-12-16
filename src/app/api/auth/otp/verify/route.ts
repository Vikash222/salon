import { NextRequest, NextResponse } from "next/server";
import { OtpPurpose } from "@/generated/prisma/client";
import { handleApiError } from "@/lib/errors";
import { otpVerifySchema } from "@/lib/validations/auth";
import { verifyOtpAndSignIn } from "@/server/services/otp.service";

export async function POST(request: NextRequest) {
  try {
    const input = otpVerifySchema.parse(await request.json());
    const user = await verifyOtpAndSignIn({
      identifier: input.identifier,
      code: input.code,
      name: input.name,
      purpose: input.purpose as OtpPurpose,
    });
    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        roleType: user.roleType,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
