import { BookingsManagerClient } from "@/components/admin/bookings-manager-client";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default async function AdminBookingsPage() {
  await requirePageAdmin("bookings:manage");
  const [bookings, staff] = await Promise.all([
    prisma.appointment.findMany({
      include: {
        staff: { select: { id: true, name: true } },
        services: { select: { serviceId: true, serviceName: true } },
      },
      orderBy: { startAt: "desc" },
      take: 150,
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
        <h1 className="text-2xl font-semibold tracking-tight">Booking Management</h1>
        <p className="text-xs text-muted-foreground">
          Confirm, check in, reschedule, cancel, reassign staff, and settle salon payments.
        </p>
      </div>
      <BookingsManagerClient
        initialBookings={bookings.map((b) => ({
          ...b,
          startAt: b.startAt.toISOString(),
        }))}
        staffList={staff}
      />
    </div>
  );
}
