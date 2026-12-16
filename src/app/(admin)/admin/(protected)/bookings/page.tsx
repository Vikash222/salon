import { BookingsManagerClient } from "@/components/admin/bookings-manager-client";
import type { SalonBusinessTypeValue } from "@/lib/gender";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default async function AdminBookingsPage() {
  const admin = await requirePageAdmin("bookings:manage");
  const [salon, bookings, staff] = await Promise.all([
    prisma.salon.findUnique({
      where: { id: admin.salonId },
      select: { businessType: true },
    }),
    prisma.appointment.findMany({
      where: { salonId: admin.salonId },
      include: {
        staff: { select: { id: true, name: true, segment: true } },
        services: { select: { serviceId: true, serviceName: true } },
      },
      orderBy: { startAt: "desc" },
      take: 150,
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
        <h1 className="text-2xl font-semibold tracking-tight">Booking Management</h1>
        <p className="text-xs text-muted-foreground">
          Confirm, check in, reschedule, cancel, reassign staff, and settle salon payments.
        </p>
      </div>
      <BookingsManagerClient
        businessType={(salon?.businessType ?? "UNISEX") as SalonBusinessTypeValue}
        initialBookings={bookings.map((b) => ({
          ...b,
          startAt: b.startAt.toISOString(),
        }))}
        staffList={staff}
      />
    </div>
  );
}
