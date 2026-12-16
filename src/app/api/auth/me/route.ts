import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ConflictError, handleApiError } from "@/lib/errors";
import { profileUpdateSchema } from "@/lib/validations/auth";
import { requireApiAuth } from "@/server/auth/guards";
import { getSessionUser } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { assertSameOrigin } from "@/server/security/csrf";
import { recordAuditLog } from "@/server/services/audit.service";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ user: null });

    const profile = await prisma.customerProfile.findUnique({
      where: { userId: user.id },
      include: { preferredStaff: { select: { id: true, name: true } } },
    });
    return NextResponse.json({ user, profile });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireApiAuth();
    const input = profileUpdateSchema.parse(await request.json());

    await prisma.user.update({
      where: { id: user.id },
      data: {
        name: input.name,
        ...(input.phone ? { phone: input.phone } : {}),
        customerProfile: {
          upsert: {
            create: {
              preferredStaffId: input.preferredStaffId ?? null,
              notes: input.notes ?? null,
              marketingOptIn: input.marketingOptIn ?? true,
            },
            update: {
              preferredStaffId: input.preferredStaffId ?? null,
              notes: input.notes ?? null,
              marketingOptIn: input.marketingOptIn ?? true,
            },
          },
        },
      },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

const accountIdentitySchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Enter a valid email address"),
});

export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requireApiAuth();
    const input = accountIdentitySchema.parse(await request.json());
    const email = input.email.toLowerCase();

    if (email !== user.email?.toLowerCase()) {
      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing && existing.id !== user.id) {
        throw new ConflictError("This email is already in use by another account");
      }
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { name: input.name, email },
    });

    await recordAuditLog({
      salonId: user.salonId,
      actorUserId: user.id,
      action: "account.identity_updated",
      entityType: "user",
      entityId: user.id,
      metadata: { name: input.name, email },
    });

    return NextResponse.json({ ok: true, name: input.name, email });
  } catch (error) {
    return handleApiError(error);
  }
}
