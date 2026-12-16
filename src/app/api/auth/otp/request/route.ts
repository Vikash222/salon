import { NextRequest, NextResponse } from "next/server";
import { OtpChannel, OtpPurpose } from "@/generated/prisma/client";
import { handleApiError } from "@/lib/errors";
import { otpRequestSchema } from "@/lib/validations/auth";
import { requestOtpCode } from "@/server/services/otp.service";

export async function POST(request: NextRequest) {
  try {
    const input = otpRequestSchema.parse(await request.json());
    const result = await requestOtpCode({
      identifier: input.identifier,
      channel: input.channel as OtpChannel,
      purpose: input.purpose as OtpPurpose,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
