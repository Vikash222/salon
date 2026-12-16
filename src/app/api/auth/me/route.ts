import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { profileUpdateSchema } from "@/lib/validations/auth";
import { requireApiAuth } from "@/server/auth/guards";
import { getSessionUser } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";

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
