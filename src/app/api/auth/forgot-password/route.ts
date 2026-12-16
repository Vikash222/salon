import { NextRequest, NextResponse } from "next/server";
import { OtpChannel } from "@/generated/prisma/client";
import { handleApiError } from "@/lib/errors";
import { forgotPasswordRequestSchema } from "@/lib/validations/auth";
import { assertSameOrigin } from "@/server/security/csrf";
import { requestPasswordResetCode } from "@/server/services/otp.service";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const input = forgotPasswordRequestSchema.parse(await request.json());
    const result = await requestPasswordResetCode({
      identifier: input.identifier,
      channel: input.channel as OtpChannel,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
