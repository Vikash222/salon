import { NotificationsManagerClient } from "@/components/admin/notifications-manager-client";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default async function AdminNotificationsPage() {
  const admin = await requirePageAdmin("bookings:manage");
  const [upcoming, logs] = await Promise.all([
    prisma.appointment.findMany({
      where: { salonId: admin.salonId, startAt: { gte: new Date() }, status: "CONFIRMED" },
      select: { id: true, bookingCode: true, customerName: true, startAt: true },
      orderBy: { startAt: "asc" },
      take: 15,
    }),
    prisma.notification.findMany({
      where: { salonId: admin.salonId },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Notifications &amp; Reminders</h1>
        <p className="text-xs text-muted-foreground">Send multi-channel booking reminders and inspect delivery history.</p>
      </div>
      <NotificationsManagerClient
        upcomingAppointments={upcoming.map((a) => ({ ...a, startAt: a.startAt.toISOString() }))}
        logs={logs.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() }))}
      />
    </div>
  );
}
