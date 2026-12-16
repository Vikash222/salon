import { CalendarViewClient } from "@/components/admin/calendar-view-client";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default async function AdminCalendarPage() {
  await requirePageAdmin("bookings:manage");

  const [appointments, staff] = await Promise.all([
    prisma.appointment.findMany({
      include: {
        staff: { select: { id: true, name: true } },
        services: { select: { serviceName: true } },
      },
      orderBy: { startAt: "asc" },
      take: 300,
    }),
    prisma.staff.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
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
