import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireApiAuth } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { assertSameOrigin } from "@/server/security/csrf";
import { recordAuditLog } from "@/server/services/audit.service";

export async function GET() {
  try {
    const user = await requireApiAuth();
    const sessions = await prisma.session.findMany({
      where: { userId: user.id, expiresAt: { gt: new Date() } },
      select: {
        id: true,
        userAgent: true,
        ipAddress: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      sessions: sessions.map((s) => ({
        ...s,
        isCurrent: s.id === user.sessionId,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

const revokeSchema = z.object({
  sessionId: z.string().optional(),
  revokeOthers: z.boolean().optional(),
});

export async function DELETE(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requireApiAuth();
    const input = revokeSchema.parse(await request.json());

    if (input.revokeOthers) {
      await prisma.session.deleteMany({
        where: { userId: user.id, id: { not: user.sessionId } },
      });
    } else if (input.sessionId) {
      await prisma.session.deleteMany({
        where: { id: input.sessionId, userId: user.id },
      });
    }

    await recordAuditLog({
      actorUserId: user.id,
      action: "auth.sessions_revoked",
      entityType: "user",
      entityId: user.id,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
