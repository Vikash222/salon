import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { assertSameOrigin } from "@/server/security/csrf";
import { recordAuditLog } from "@/server/services/audit.service";

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const admin = await requireApiAdmin("settings:manage");

    const now = new Date();
    const ninetyDaysAgo = new Date(now.getTime() - NINETY_DAYS_MS);
    const sevenDaysAgo = new Date(now.getTime() - SEVEN_DAYS_MS);

    const [sessions, otps, notifications, auditLogs, webhookEvents] = await prisma.$transaction([
      prisma.session.deleteMany({ where: { expiresAt: { lt: now } } }),
      prisma.otpVerification.deleteMany({
        where: {
          OR: [{ expiresAt: { lt: now } }, { consumedAt: { lt: sevenDaysAgo } }],
        },
      }),
      prisma.notification.deleteMany({
        where: { salonId: admin.salonId, createdAt: { lt: ninetyDaysAgo } },
      }),
      prisma.auditLog.deleteMany({
        where: { salonId: admin.salonId, createdAt: { lt: ninetyDaysAgo } },
      }),
      prisma.paymentWebhookEvent.deleteMany({ where: { processedAt: { lt: ninetyDaysAgo } } }),
    ]);

    const deleted = {
      sessions: sessions.count,
      otps: otps.count,
      notifications: notifications.count,
      auditLogs: auditLogs.count,
      webhookEvents: webhookEvents.count,
      total:
        sessions.count +
        otps.count +
        notifications.count +
        auditLogs.count +
        webhookEvents.count,
    };

    await recordAuditLog({
      salonId: admin.salonId,
      actorUserId: admin.id,
      action: "database.cleanup",
      entityType: "system",
      entityId: "database",
      metadata: deleted,
    });

    return NextResponse.json({ ok: true, data: { deleted } });
  } catch (error) {
    return handleApiError(error);
  }
}
