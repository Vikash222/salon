import { Suspense } from "react";
import { ProfileClient } from "@/components/customer/profile-client";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePageAuth } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default function ProfilePage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
      <ProfileContent />
    </Suspense>
  );
}

async function ProfileContent() {
  const user = await requirePageAuth("/login?next=/profile");
  const [profile, favRows, paymentRows, notifRows] = await Promise.all([
    prisma.customerProfile.findUnique({ where: { userId: user.id } }),
    prisma.favoriteService.findMany({
      where: { userId: user.id },
      include: { service: true },
    }),
    prisma.payment.findMany({
      where: { appointment: { customerId: user.id } },
      include: { appointment: { select: { bookingCode: true } } },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.notification.findMany({
      where: { userId: user.id, channel: "IN_APP" },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  return (
    <ProfileClient
      user={{ id: user.id, name: user.name, email: user.email, phone: user.phone }}
      profile={profile ? { loyaltyPoints: profile.loyaltyPoints, notes: profile.notes } : null}
      favorites={favRows.map((f) => ({
        id: f.service.id,
        slug: f.service.slug,
        name: f.service.name,
        pricePaise: f.service.discountPricePaise ?? f.service.pricePaise,
        durationMin: f.service.durationMin,
      }))}
      payments={paymentRows.map((p) => ({
        id: p.id,
        receiptNumber: p.receiptNumber,
        amountPaise: p.amountPaise,
        status: p.status,
        provider: p.provider,
        createdAt: p.createdAt.toISOString(),
        bookingCode: p.appointment.bookingCode,
      }))}
      notifications={notifRows.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        createdAt: n.createdAt.toISOString(),
        readAt: n.readAt ? n.readAt.toISOString() : null,
      }))}
    />
  );
}
