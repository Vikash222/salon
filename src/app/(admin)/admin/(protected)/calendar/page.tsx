import { CalendarViewClient } from "@/components/admin/calendar-view-client";
import type { SalonBusinessTypeValue } from "@/lib/gender";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default async function AdminCalendarPage() {
  const admin = await requirePageAdmin("bookings:manage");

  const [salon, appointments, staff] = await Promise.all([
    prisma.salon.findUnique({
      where: { id: admin.salonId },
      select: { businessType: true },
    }),
    prisma.appointment.findMany({
      where: { salonId: admin.salonId },
      include: {
        staff: { select: { id: true, name: true, segment: true } },
        services: { select: { serviceName: true } },
      },
      orderBy: { startAt: "asc" },
      take: 300,
    }),
    prisma.staff.findMany({
      where: { salonId: admin.salonId, isActive: true },
      select: { id: true, name: true, segment: true },
      orderBy: { sortOrder: "asc" },
    }),
  ]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Booking Calendar</h1>
        <p className="text-xs text-muted-foreground">Daily, weekly, and monthly studio schedule.</p>
      </div>
      <CalendarViewClient
        businessType={(salon?.businessType ?? "UNISEX") as SalonBusinessTypeValue}
        appointments={appointments.map((a) => ({
          ...a,
          startAt: a.startAt.toISOString(),
          endAt: a.endAt.toISOString(),
        }))}
        staffList={staff}
      />
    </div>
  );
}
