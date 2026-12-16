import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { resetPasswordSchema } from "@/lib/validations/auth";
import { assertSameOrigin } from "@/server/security/csrf";
import { resetPasswordWithOtp } from "@/server/services/otp.service";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const input = resetPasswordSchema.parse(await request.json());
    const result = await resetPasswordWithOtp(input);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
