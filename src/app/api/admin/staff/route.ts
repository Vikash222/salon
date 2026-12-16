import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { GenderSegment } from "@/generated/prisma/client";
import { handleApiError, NotFoundError, ValidationError } from "@/lib/errors";
import { staffUpsertSchema } from "@/lib/validations/admin";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";
import { assertSalonOwnership } from "@/server/tenant/resolve-salon";

export async function GET() {
  try {
    const admin = await requireApiAdmin("staff:manage");
    const staff = await prisma.staff.findMany({
      where: { salonId: admin.salonId },
      include: {
        services: { include: { service: { select: { id: true, name: true, segment: true } } } },
        schedules: { orderBy: { dayOfWeek: "asc" } },
        breaks: true,
        leaves: { orderBy: { startDate: "desc" } },
      },
      orderBy: [{ segment: "asc" }, { sortOrder: "asc" }],
    });
    return NextResponse.json({ staff });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireApiAdmin("staff:manage");
    const input = staffUpsertSchema.parse(await request.json());

    if (input.id) {
      const existing = await prisma.staff.findUnique({ where: { id: input.id } });
      if (!existing) throw new NotFoundError("Staff member", input.id);
      assertSalonOwnership(existing.salonId, admin.salonId, "Staff member");
    }

    if (input.serviceIds.length > 0) {
      const validServices = await prisma.service.findMany({
        where: { id: { in: input.serviceIds }, salonId: admin.salonId },
        select: { id: true, segment: true },
      });
      if (validServices.length !== input.serviceIds.length) {
        throw new ValidationError("One or more assigned services do not belong to your salon");
      }
      if (validServices.some((s) => s.segment !== input.segment)) {
        throw new ValidationError(
          `Specialists under ${input.segment} can only be assigned ${input.segment} services`,
        );
      }
    }

    const staff = await prisma.$transaction(async (tx) => {
      const baseData = {
        salonId: admin.salonId,
        segment: input.segment as GenderSegment,
        name: input.name,
        slug: input.slug,
        title: input.title,
        specialty: input.specialty || null,
        bio: input.bio || null,
        avatarUrl: input.avatarUrl || "/images/salon/service-hair.png",
        phone: input.phone || null,
        email: input.email || null,
        experienceYears: input.experienceYears,
        isActive: input.isActive,
      };

      const member = input.id
        ? await tx.staff.update({ where: { id: input.id }, data: baseData })
        : await tx.staff.create({ data: baseData });

      await tx.staffService.deleteMany({ where: { staffId: member.id } });
      if (input.serviceIds.length > 0) {
        await tx.staffService.createMany({
          data: input.serviceIds.map((serviceId) => ({ staffId: member.id, serviceId })),
        });
      }

      if (input.schedules && input.schedules.length > 0) {
        for (const sch of input.schedules) {
          await tx.staffSchedule.upsert({
            where: { staffId_dayOfWeek: { staffId: member.id, dayOfWeek: sch.dayOfWeek } },
            update: { startTime: sch.startTime, endTime: sch.endTime, isWorking: sch.isWorking },
            create: {
              staffId: member.id,
              dayOfWeek: sch.dayOfWeek,
              startTime: sch.startTime,
              endTime: sch.endTime,
              isWorking: sch.isWorking,
            },
          });
        }
      } else if (!input.id) {
        for (let day = 0; day <= 6; day++) {
          await tx.staffSchedule.create({
            data: {
              staffId: member.id,
              dayOfWeek: day,
              startTime: "09:30",
              endTime: "19:30",
              isWorking: true,
            },
          });
        }
      }

      return member;
    });

    await recordAuditLog({
      salonId: admin.salonId,
      actorUserId: admin.id,
      action: input.id ? "staff.updated" : "staff.created",
      entityType: "staff",
      entityId: staff.id,
      metadata: { segment: staff.segment },
    });

    revalidateTag("catalog", { expire: 0 });
    revalidatePath("/");
    revalidatePath("/book");
    return NextResponse.json({ staff }, { status: input.id ? 200 : 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const admin = await requireApiAdmin("staff:manage");
    const { id } = z.object({ id: z.string().min(1) }).parse(await request.json());
    const existing = await prisma.staff.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Staff member", id);
    assertSalonOwnership(existing.salonId, admin.salonId, "Staff member");

    await prisma.staff.update({ where: { id }, data: { isActive: false } });
    revalidateTag("catalog", { expire: 0 });
    revalidatePath("/");
    revalidatePath("/book");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
