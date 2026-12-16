import { StaffManagerClient } from "@/components/admin/staff-manager-client";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default async function AdminStaffPage() {
  const admin = await requirePageAdmin(["staff:manage", "staff:view", "bookings:manage"]);
  const canManage = admin.permissions.includes("staff:manage");

  const [staff, services] = await Promise.all([
    prisma.staff.findMany({
      include: {
        services: { include: { service: { select: { name: true } } } },
        schedules: { orderBy: { dayOfWeek: "asc" } },
        breaks: true,
        leaves: { orderBy: { startDate: "desc" } },
        appointments: {
          where: { startAt: { gte: new Date() }, status: { not: "CANCELLED" } },
          select: { id: true, bookingCode: true, customerName: true, startAt: true, status: true },
          orderBy: { startAt: "asc" },
          take: 5,
        },
      },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.service.findMany({ where: { isActive: true }, select: { id: true, name: true } }),
  ]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Staff &amp; Schedules</h1>
        <p className="text-xs text-muted-foreground">
          {canManage
            ? "Manage specialists, assigned services, hours, breaks, and leaves."
            : "Front-desk view of specialist schedules, breaks, leaves, and upcoming slots."}
        </p>
      </div>
      <StaffManagerClient
        canManage={canManage}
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
