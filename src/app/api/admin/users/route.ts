import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { UserRoleType } from "@/generated/prisma/client";
import { ConflictError, handleApiError } from "@/lib/errors";
import { hashSecret } from "@/server/auth/password";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";
import { assertSalonOwnership } from "@/server/tenant/resolve-salon";

export async function GET() {
  try {
    const actor = await requireApiAdmin("users:manage");
    const [admins, roles] = await Promise.all([
      prisma.adminUser.findMany({
        where: { salonId: actor.salonId },
        include: {
          user: { select: { id: true, name: true, email: true, phone: true, isActive: true, createdAt: true } },
          role: true,
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.role.findMany({
        include: { permissions: { include: { permission: true } } },
        orderBy: { name: "asc" },
      }),
    ]);
    return NextResponse.json({ admins, roles });
  } catch (error) {
    return handleApiError(error);
  }
}

const createAdminSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  password: z.string().min(8).max(72),
  roleId: z.string().min(1),
  title: z.string().trim().min(2).max(80).default("Salon Manager"),
});

export async function POST(request: NextRequest) {
  try {
    const actor = await requireApiAdmin("users:manage");
    const input = createAdminSchema.parse(await request.json());
    const email = input.email.toLowerCase();

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictError("A user with this email already exists");

    const passwordHash = await hashSecret(input.password);
    const created = await prisma.user.create({
      data: {
        name: input.name,
        email,
        passwordHash,
        roleType: UserRoleType.ADMIN,
        emailVerifiedAt: new Date(),
        adminUser: {
          create: {
            salonId: actor.salonId,
            roleId: input.roleId,
            title: input.title,
          },
        },
      },
      include: { adminUser: { include: { role: true } } },
    });

    await recordAuditLog({
      salonId: actor.salonId,
      actorUserId: actor.id,
      action: "admin_user.created",
      entityType: "user",
      entityId: created.id,
      metadata: { roleId: input.roleId },
    });

    return NextResponse.json({ admin: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

const patchAdminSchema = z.object({
  adminUserId: z.string().min(1),
  roleId: z.string().min(1).optional(),
  title: z.string().trim().min(2).max(80).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(request: NextRequest) {
  try {
    const actor = await requireApiAdmin("users:manage");
    const input = patchAdminSchema.parse(await request.json());

    const target = await prisma.adminUser.findUnique({ where: { id: input.adminUserId } });
    if (!target) {
      return NextResponse.json({ error: { code: "NOT_FOUND", message: "Admin user not found" } }, { status: 404 });
    }
    assertSalonOwnership(target.salonId, actor.salonId, "Admin user");

    if (input.roleId || input.title) {
      await prisma.adminUser.update({
        where: { id: input.adminUserId },
        data: {
          ...(input.roleId ? { roleId: input.roleId } : {}),
          ...(input.title ? { title: input.title } : {}),
        },
      });
    }

    if (typeof input.isActive === "boolean" && target.userId !== actor.id) {
      await prisma.user.update({
        where: { id: target.userId },
        data: { isActive: input.isActive },
      });
    }

    await recordAuditLog({
      salonId: actor.salonId,
      actorUserId: actor.id,
      action: "admin_user.updated",
      entityType: "admin_user",
      entityId: input.adminUserId,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
