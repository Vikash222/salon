import { NextRequest, NextResponse } from "next/server";
import { UserRoleType } from "@/generated/prisma/client";
import { ConflictError, handleApiError } from "@/lib/errors";
import { registerSchema } from "@/lib/validations/auth";
import { hashSecret } from "@/server/auth/password";
import { createSession } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { assertSameOrigin } from "@/server/security/csrf";
import { assertRateLimit } from "@/server/security/rate-limit";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const body = await request.json();
    const input = registerSchema.parse(body);
    const email = input.email.toLowerCase();

    assertRateLimit(`register:${email}`, 6, 15 * 60 * 1000);

    const existing = await prisma.user.findFirst({
      where: { OR: [{ email }, { phone: input.phone }] },
    });
    if (existing) {
      throw new ConflictError("An account with this email or phone already exists");
    }

    const passwordHash = await hashSecret(input.password);
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email,
        phone: input.phone,
        passwordHash,
        roleType: UserRoleType.CUSTOMER,
        customerProfile: { create: {} },
      },
    });

    await createSession(user.id);

    return NextResponse.json(
      {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          roleType: user.roleType,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
