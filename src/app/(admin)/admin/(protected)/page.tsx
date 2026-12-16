import { ArrowRight, Calendar, CreditCard, Users, XCircle } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { AppointmentStatus, PaymentStatus } from "@/generated/prisma/client";
import { Badge } from "@/components/ui/badge";
import { formatDateInZone, formatPrice, formatTimeInZone } from "@/lib/format";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const admin = await requirePageAdmin();
  await connection();
  const { denied } = await searchParams;
  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(now);
  endOfDay.setHours(23, 59, 59, 999);

  const [
    totalBookings,
    todayBookings,
    upcomingBookings,
    totalCustomers,
    cancelledBookings,
    revenueAgg,
    pendingPaymentsAgg,
    recentAppointments,
    recentAudit,
  ] = await Promise.all([
    prisma.appointment.count({ where: { salonId: admin.salonId } }),
    prisma.appointment.count({
      where: {
        salonId: admin.salonId,
        startAt: { gte: startOfDay, lte: endOfDay },
        status: { not: AppointmentStatus.CANCELLED },
      },
    }),
    prisma.appointment.count({
      where: {
        salonId: admin.salonId,
        startAt: { gte: now },
        status: { in: [AppointmentStatus.CONFIRMED, AppointmentStatus.CHECKED_IN] },
      },
    }),
    prisma.user.count({
      where: { roleType: "CUSTOMER", appointments: { some: { salonId: admin.salonId } } },
    }),
    prisma.appointment.count({
      where: { salonId: admin.salonId, status: AppointmentStatus.CANCELLED },
    }),
    prisma.payment.aggregate({
      where: { status: PaymentStatus.CAPTURED, appointment: { salonId: admin.salonId } },
      _sum: { amountPaise: true },
    }),
    prisma.appointment.aggregate({
      where: {
        salonId: admin.salonId,
        status: { in: [AppointmentStatus.CONFIRMED, AppointmentStatus.CHECKED_IN, AppointmentStatus.COMPLETED] },
        amountDuePaise: { gt: 0 },
      },
      _sum: { amountDuePaise: true },
    }),
    prisma.appointment.findMany({
      where: { salonId: admin.salonId },
      include: { staff: true, services: true },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.auditLog.findMany({
      where: { salonId: admin.salonId },
      include: { actor: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
  ]);

  const metrics = [
    { label: "Total Bookings", value: String(totalBookings), sub: `${todayBookings} today`, icon: Calendar },
    { label: "Upcoming", value: String(upcomingBookings), sub: "Confirmed slots", icon: Calendar },
    { label: "Customers", value: String(totalCustomers), sub: "Registered guests", icon: Users },
    {
      label: "Captured Revenue",
      value: formatPrice(revenueAgg._sum.amountPaise ?? 0),
      sub: `${formatPrice(pendingPaymentsAgg._sum.amountDuePaise ?? 0)} pending`,
      icon: CreditCard,
    },
    { label: "Cancelled", value: String(cancelledBookings), sub: "All-time", icon: XCircle },
  ];

  return (
    <div className="space-y-6">
      {denied ? (
        <div className="rounded-xl border border-amber-900/20 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          Your role does not have the <strong className="font-mono">{denied}</strong> permission required for that section.
        </div>
      ) : null}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard Overview</h1>
        <p className="text-xs text-muted-foreground">Live salon performance, bookings, and activity.</p>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        {metrics.map((m) => {
          const Icon = m.icon;
          return (
            <div key={m.label} className="app-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{m.label}</span>
                <Icon className="size-4" />
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold tracking-tight">{m.value}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{m.sub}</p>
            </div>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <section className="app-card p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">Recent Bookings</h2>
            <Link
              href="/admin/bookings"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              Manage all <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="space-y-2.5">
            {recentAppointments.map((appt) => (
              <div
                key={appt.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 p-3 text-xs"
              >
                <div>
                  <p className="font-semibold">
                    {appt.customerName} • <span className="font-mono">{appt.bookingCode}</span>
                  </p>
                  <p className="text-muted-foreground">
                    {appt.services.map((s) => s.serviceName).join(", ")} with {appt.staff.name}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                    {formatDateInZone(appt.startAt, appt.timezone)} •{" "}
                    {formatTimeInZone(appt.startAt, appt.timezone)}
                  </p>
                </div>
                <div className="text-right">
                  <Badge variant="secondary" className="rounded-full text-[10px]">
                    {appt.status}
                  </Badge>
                  <p className="mt-1 font-mono font-semibold">{formatPrice(appt.totalPaise)}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="app-card p-5 lg:col-span-5">
          <h2 className="mb-4 text-base font-semibold">Recent Activity</h2>
          <div className="space-y-3">
            {recentAudit.length === 0 ? (
              <p className="text-xs text-muted-foreground">No audit events recorded yet.</p>
            ) : (
              recentAudit.map((item) => (
                <div key={item.id} className="border-b border-border/60 pb-2.5 text-xs last:border-0">
                  <p className="font-medium text-foreground">{item.action}</p>
                  <p className="text-muted-foreground">
                    {item.actor?.name ?? "System"} • {item.entityType}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                    {formatDateInZone(item.createdAt)} {formatTimeInZone(item.createdAt)}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
