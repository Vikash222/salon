import "server-only";
import {
  NotificationChannel,
  NotificationStatus,
  NotificationType,
  OtpChannel,
  OtpPurpose,
  UserRoleType,
} from "@/generated/prisma/client";
import {
  RateLimitError,
  ServiceUnavailableError,
  UnauthorizedError,
  ValidationError,
} from "@/lib/errors";
import { generateNumericOtp, hashSecret, verifySecret } from "@/server/auth/password";
import { createSession } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { assertRateLimit } from "@/server/security/rate-limit";
import { recordAuditLog } from "./audit.service";
import { sendEmailNotification, sendSmsNotification } from "./notification.service";

const OTP_LOGIN_EXPIRY_MS = 5 * 60 * 1000;
const PASSWORD_RESET_EXPIRY_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;

async function assertDbOtpCooldown(identifier: string, purpose: OtpPurpose) {
  const latest = await prisma.otpVerification.findFirst({
    where: { identifier, purpose },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (latest) {
    const elapsedMs = Date.now() - latest.createdAt.getTime();
    if (elapsedMs < RESEND_COOLDOWN_MS) {
      const retryAfterSec = Math.max(1, Math.ceil((RESEND_COOLDOWN_MS - elapsedMs) / 1000));
      throw new RateLimitError(retryAfterSec);
    }
  }
}

export async function requestOtpCode(params: {
  identifier: string;
  channel: OtpChannel;
  purpose: OtpPurpose;
}) {
  const normalized = params.identifier.trim().toLowerCase();
  await assertDbOtpCooldown(normalized, params.purpose);
  assertRateLimit(`otp:req:${normalized}`, 5, 15 * 60 * 1000);

  if (params.channel === OtpChannel.EMAIL && !normalized.includes("@")) {
    throw new ValidationError("Provide a valid email address for email OTP");
  }

  const expiryMs =
    params.purpose === OtpPurpose.RESET_PASSWORD
      ? PASSWORD_RESET_EXPIRY_MS
      : OTP_LOGIN_EXPIRY_MS;

  const code = generateNumericOtp(6);
  const codeHash = await hashSecret(code);
  const expiresAt = new Date(Date.now() + expiryMs);

  const createdOtp = await prisma.otpVerification.create({
    data: {
      identifier: normalized,
      channel: params.channel,
      purpose: params.purpose,
      codeHash,
      expiresAt,
    },
  });

  const actionLabel =
    params.purpose === OtpPurpose.RESET_PASSWORD ? "password reset" : "verification";
  const minutesLabel = Math.round(expiryMs / 60_000);
  const message = `Your Atelier Luxe Salon ${actionLabel} code is ${code}. It expires in ${minutesLabel} minutes.`;

  const delivery =
    params.channel === OtpChannel.EMAIL
      ? await sendEmailNotification({
          to: normalized,
          subject:
            params.purpose === OtpPurpose.RESET_PASSWORD
              ? "Atelier Luxe Password Reset Code"
              : "Your Atelier Luxe Salon Verification Code",
          text: message,
        })
      : await sendSmsNotification({
          phone: normalized,
          message,
        });

  await prisma.notification.create({
    data: {
      channel:
        params.channel === OtpChannel.EMAIL ? NotificationChannel.EMAIL : NotificationChannel.SMS,
      type: NotificationType.OTP,
      title: params.purpose === OtpPurpose.RESET_PASSWORD ? "Password Reset Code" : "Verification Code",
      body: `6-digit ${actionLabel} code issued`,
      recipient: normalized,
      status: delivery.delivered ? NotificationStatus.SENT : NotificationStatus.FAILED,
      errorMessage: delivery.error ?? null,
      sentAt: delivery.delivered ? new Date() : null,
    },
  });

  if (!delivery.delivered) {
    await prisma.otpVerification.delete({ where: { id: createdOtp.id } }).catch(() => undefined);
    throw new ServiceUnavailableError(
      delivery.error ?? "Unable to deliver OTP right now. Check SMTP/SMS configuration.",
      "OTP_DELIVERY_FAILED",
    );
  }

  return {
    sent: true,
    channel: params.channel,
    expiresInSeconds: expiryMs / 1000,
    cooldownSeconds: RESEND_COOLDOWN_MS / 1000,
  };
}

export async function requestPasswordResetCode(params: {
  identifier: string;
  channel: OtpChannel;
}) {
  const normalized = params.identifier.trim().toLowerCase();
  await assertDbOtpCooldown(normalized, OtpPurpose.RESET_PASSWORD);
  assertRateLimit(`pwreset:req:${normalized}`, 5, 15 * 60 * 1000);

  if (params.channel === OtpChannel.EMAIL && !normalized.includes("@")) {
    throw new ValidationError("Provide a valid email address");
  }

  const isEmail = normalized.includes("@");
  const user = await prisma.user.findFirst({
    where: isEmail ? { email: normalized } : { phone: normalized },
    select: { id: true, isActive: true },
  });

  if (user && user.isActive) {
    return requestOtpCode({
      identifier: normalized,
      channel: params.channel,
      purpose: OtpPurpose.RESET_PASSWORD,
    });
  }

  // Record a synthetic cooldown entry to keep uniform timing & cooldown without leaking account presence
  await prisma.otpVerification.create({
    data: {
      identifier: normalized,
      channel: params.channel,
      purpose: OtpPurpose.RESET_PASSWORD,
      codeHash: "noop:noop",
      expiresAt: new Date(Date.now() + PASSWORD_RESET_EXPIRY_MS),
      consumedAt: new Date(),
    },
  });

  return {
    sent: true,
    channel: params.channel,
    expiresInSeconds: PASSWORD_RESET_EXPIRY_MS / 1000,
    cooldownSeconds: RESEND_COOLDOWN_MS / 1000,
  };
}

export async function resetPasswordWithOtp(params: {
  identifier: string;
  code: string;
  newPassword: string;
}) {
  const normalized = params.identifier.trim().toLowerCase();
  assertRateLimit(`pwreset:verify:${normalized}`, 8, 15 * 60 * 1000);

  const record = await prisma.otpVerification.findFirst({
    where: {
      identifier: normalized,
      purpose: OtpPurpose.RESET_PASSWORD,
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!record) {
    throw new UnauthorizedError("Reset code expired or invalid. Request a new code.");
  }

  if (record.attempts >= record.maxAttempts) {
    throw new UnauthorizedError("Too many failed code attempts. Request a new reset code.");
  }

  const valid = await verifySecret(params.code, record.codeHash);
  if (!valid) {
    await prisma.otpVerification.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    const remaining = Math.max(0, record.maxAttempts - (record.attempts + 1));
    throw new UnauthorizedError(
      `Invalid reset code (${remaining} attempt${remaining === 1 ? "" : "s"} remaining).`,
    );
  }

  const isEmail = normalized.includes("@");
  const user = await prisma.user.findFirst({
    where: isEmail ? { email: normalized } : { phone: normalized },
  });

  if (!user || !user.isActive) {
    throw new UnauthorizedError("Account is unavailable for password reset.");
  }

  const passwordHash = await hashSecret(params.newPassword);

  await prisma.$transaction([
    prisma.otpVerification.update({
      where: { id: record.id },
      data: { consumedAt: new Date() },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        passwordChangedAt: new Date(),
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    }),
    // Invalidate all active sessions everywhere on password reset
    prisma.session.deleteMany({ where: { userId: user.id } }),
  ]);

  await recordAuditLog({
    actorUserId: user.id,
    action: "auth.password_reset",
    entityType: "user",
    entityId: user.id,
  });

  return { reset: true };
}

export async function verifyOtpAndSignIn(params: {
  identifier: string;
  code: string;
  name?: string;
  purpose: OtpPurpose;
}) {
  const normalized = params.identifier.trim().toLowerCase();
  assertRateLimit(`otp:verify:${normalized}`, 10, 10 * 60 * 1000);

  const record = await prisma.otpVerification.findFirst({
    where: {
      identifier: normalized,
      purpose: params.purpose,
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!record) {
    throw new UnauthorizedError("OTP code expired or not found. Request a new code.");
  }

  if (record.attempts >= record.maxAttempts) {
    throw new UnauthorizedError("Maximum verification attempts reached. Request a new code.");
  }

  const isValid = await verifySecret(params.code, record.codeHash);
  if (!isValid) {
    await prisma.otpVerification.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    throw new UnauthorizedError("Invalid verification code.");
  }

  await prisma.otpVerification.update({
    where: { id: record.id },
    data: { consumedAt: new Date() },
  });

  const isEmail = normalized.includes("@");
  let user = await prisma.user.findFirst({
    where: isEmail ? { email: normalized } : { phone: normalized },
  });

  if (!user) {
    user = await prisma.user.create({
      data: {
        email: isEmail ? normalized : null,
        phone: isEmail ? null : normalized,
        name: params.name?.trim() || "Salon Guest",
        roleType: UserRoleType.CUSTOMER,
        emailVerifiedAt: isEmail ? new Date() : null,
        phoneVerifiedAt: isEmail ? null : new Date(),
        customerProfile: { create: {} },
      },
    });
  } else {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(isEmail ? { emailVerifiedAt: new Date() } : { phoneVerifiedAt: new Date() }),
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
  }

  await createSession(user.id);
  return user;
}
