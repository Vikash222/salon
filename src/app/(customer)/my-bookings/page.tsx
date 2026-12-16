import { Suspense } from "react";
import { MyBookingsClient } from "@/components/customer/my-bookings-client";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePageAuth } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default function MyBookingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
      <MyBookingsContent />
    </Suspense>
  );
}

async function MyBookingsContent() {
  const user = await requirePageAuth("/login?next=/my-bookings");
  const rows = await prisma.appointment.findMany({
    where: { customerId: user.id },
    include: {
      staff: { select: { id: true, name: true, title: true } },
      services: { select: { serviceId: true, serviceName: true, durationMin: true } },
      payments: { select: { receiptNumber: true, status: true }, orderBy: { createdAt: "desc" } },
      review: { select: { id: true, rating: true } },
    },
    orderBy: { startAt: "desc" },
  });

  const serialized = rows.map((r) => ({
    ...r,
    startAt: r.startAt.toISOString(),
    endAt: r.endAt.toISOString(),
  }));

  return <MyBookingsClient appointments={serialized} />;
}
