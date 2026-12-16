import { NextRequest, NextResponse } from "next/server";
import { handleApiError, UnauthorizedError } from "@/lib/errors";
import { changePasswordSchema } from "@/lib/validations/auth";
import { requireApiAuth } from "@/server/auth/guards";
import { hashSecret, verifySecret } from "@/server/auth/password";
import { prisma } from "@/server/db/prisma";
import { assertSameOrigin } from "@/server/security/csrf";
import { recordAuditLog } from "@/server/services/audit.service";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const sessionUser = await requireApiAuth();
    const input = changePasswordSchema.parse(await request.json());

    const user = await prisma.user.findUnique({ where: { id: sessionUser.id } });
    if (!user || !user.passwordHash) {
      throw new UnauthorizedError("Password login is not configured for this account");
    }

    const ok = await verifySecret(input.currentPassword, user.passwordHash);
    if (!ok) {
      throw new UnauthorizedError("Current password is incorrect");
    }

    const newHash = await hashSecret(input.newPassword);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: newHash,
          passwordChangedAt: new Date(),
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      }),
      // Revoke all other devices while keeping the current session alive
      prisma.session.deleteMany({
        where: { userId: user.id, id: { not: sessionUser.sessionId } },
      }),
    ]);

    await recordAuditLog({
      actorUserId: user.id,
      action: "auth.password_changed",
      entityType: "user",
      entityId: user.id,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
