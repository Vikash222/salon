import { NextRequest, NextResponse } from "next/server";
import { UserRoleType } from "@/generated/prisma/client";
import { ForbiddenError, handleApiError, UnauthorizedError } from "@/lib/errors";
import { loginPasswordSchema } from "@/lib/validations/auth";
import { verifySecret } from "@/server/auth/password";
import { createSession } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { assertSameOrigin } from "@/server/security/csrf";
import { assertRateLimit } from "@/server/security/rate-limit";
import { recordAuditLog } from "@/server/services/audit.service";

const MAX_ATTEMPTS_BEFORE_LOCK = 5;

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const body = await request.json();
    const { email, password } = loginPasswordSchema.parse(body);
    const normalizedEmail = email.toLowerCase();
    const adminOnly = request.nextUrl.searchParams.get("scope") === "admin";
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";

    assertRateLimit(`login:ip:${ip}`, 30, 10 * 60 * 1000);

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { adminUser: { include: { role: true } } },
    });

    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((user.lockedUntil.getTime() - Date.now()) / 1000),
      );
      return NextResponse.json(
        {
          error: {
            code: "ACCOUNT_LOCKED",
            message: "Too many incorrect password attempts. Please wait before trying again.",
            details: {
              retryAfterSec,
              lockedUntilIso: user.lockedUntil.toISOString(),
            },
          },
        },
        { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
      );
    }

    if (!user || !user.passwordHash || !(await verifySecret(password, user.passwordHash))) {
      if (user) {
        const nextAttempts = user.failedLoginAttempts + 1;
        const shouldLock = nextAttempts >= MAX_ATTEMPTS_BEFORE_LOCK;
        const lockDurationSec = nextAttempts >= 8 ? 15 * 60 : 5 * 60;
        const lockedUntil = shouldLock ? new Date(Date.now() + lockDurationSec * 1000) : null;

        await prisma.user.update({
          where: { id: user.id },
          data: {
            failedLoginAttempts: nextAttempts,
            ...(lockedUntil ? { lockedUntil } : {}),
          },
        });

        await recordAuditLog({
          actorUserId: user.id,
          action: shouldLock ? "auth.lockout_triggered" : "auth.login_failed",
          entityType: "user",
          entityId: user.id,
          metadata: { attempts: nextAttempts, adminOnly },
          ipAddress: ip,
        });

        if (lockedUntil) {
          return NextResponse.json(
            {
              error: {
                code: "ACCOUNT_LOCKED",
                message: "Account temporarily locked due to repeated incorrect passwords.",
                details: {
                  retryAfterSec: lockDurationSec,
                  lockedUntilIso: lockedUntil.toISOString(),
                },
              },
            },
            { status: 429, headers: { "Retry-After": String(lockDurationSec) } },
          );
        }

        const remaining = MAX_ATTEMPTS_BEFORE_LOCK - nextAttempts;
        return NextResponse.json(
          {
            error: {
              code: "UNAUTHORIZED",
              message: `Invalid email or password (${remaining} attempt${remaining === 1 ? "" : "s"} remaining).`,
              details: { remainingAttempts: remaining },
            },
          },
          { status: 401 },
        );
      }

      throw new UnauthorizedError("Invalid email or password");
    }

    if (!user.isActive) {
      throw new ForbiddenError("This account has been deactivated");
    }

    if (adminOnly && (user.roleType !== UserRoleType.ADMIN || !user.adminUser)) {
      throw new ForbiddenError("Administrator privileges required for this portal");
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });

    await createSession(user.id);
    await recordAuditLog({
      actorUserId: user.id,
      action: "auth.login_success",
      entityType: "user",
      entityId: user.id,
      metadata: { adminOnly },
      ipAddress: ip,
    });

    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        roleType: user.roleType,
        adminRole: user.adminUser?.role.name ?? null,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
