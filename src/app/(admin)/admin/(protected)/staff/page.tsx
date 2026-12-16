import { StaffManagerClient } from "@/components/admin/staff-manager-client";
import type { SalonBusinessTypeValue } from "@/lib/gender";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default async function AdminStaffPage() {
  const admin = await requirePageAdmin(["staff:manage", "staff:view", "bookings:manage"]);
  const canManage = admin.permissions.includes("staff:manage");

  const [salon, staff, services] = await Promise.all([
    prisma.salon.findUnique({
      where: { id: admin.salonId },
      select: { businessType: true },
    }),
    prisma.staff.findMany({
      where: { salonId: admin.salonId },
      include: {
        services: { include: { service: { select: { name: true } } } },
        schedules: { orderBy: { dayOfWeek: "asc" } },
        breaks: true,
        leaves: { orderBy: { startDate: "desc" } },
        appointments: {
          where: { salonId: admin.salonId, startAt: { gte: new Date() }, status: { not: "CANCELLED" } },
          select: { id: true, bookingCode: true, customerName: true, startAt: true, status: true },
          orderBy: { startAt: "asc" },
          take: 5,
        },
      },
      orderBy: [{ segment: "asc" }, { sortOrder: "asc" }],
    }),
    prisma.service.findMany({
      where: { salonId: admin.salonId, isActive: true },
      select: { id: true, name: true, segment: true },
    }),
  ]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Staff &amp; Schedules</h1>
        <p className="text-xs text-muted-foreground">
          {canManage
            ? "Manage Men & Women specialists, assigned services, hours, breaks, and leaves."
            : "Front-desk view of specialist schedules, breaks, leaves, and upcoming slots."}
        </p>
      </div>
      <StaffManagerClient
        canManage={canManage}
        businessType={(salon?.businessType ?? "UNISEX") as SalonBusinessTypeValue}
        staffList={staff.map((m) => ({
          ...m,
          leaves: m.leaves.map((l) => ({
            ...l,
            startDate: l.startDate.toISOString(),
            endDate: l.endDate.toISOString(),
          })),
          appointments: m.appointments.map((a) => ({
            ...a,
            startAt: a.startAt.toISOString(),
          })),
        }))}
        allServices={services}
      />
    </div>
  );
}
