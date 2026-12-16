import { formatDateInZone, formatPrice } from "@/lib/format";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default async function AdminReportsPage() {
  const admin = await requirePageAdmin("reports:view");

  const [byStatus, byProvider, topServices, auditLogs] = await Promise.all([
    prisma.appointment.groupBy({
      by: ["status"],
      where: { salonId: admin.salonId },
      _count: { _all: true },
      _sum: { totalPaise: true },
    }),
    prisma.payment.groupBy({
      by: ["provider", "status"],
      where: { appointment: { salonId: admin.salonId } },
      _count: { _all: true },
      _sum: { amountPaise: true },
    }),
    prisma.appointmentService.groupBy({
      by: ["serviceName"],
      where: { appointment: { salonId: admin.salonId } },
      _count: { _all: true },
      _sum: { pricePaise: true },
      orderBy: { _count: { serviceId: "desc" } },
      take: 8,
    }),
    prisma.auditLog.findMany({
      where: { salonId: admin.salonId },
      include: { actor: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Reports &amp; Audit Trail</h1>
        <p className="text-xs text-muted-foreground">Real-time revenue, booking breakdown, and security audit logs.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="app-card space-y-3 p-5">
          <h2 className="text-sm font-semibold">Bookings by Status</h2>
          {byStatus.map((row) => (
            <div key={row.status} className="flex items-center justify-between text-xs">
              <span>{row.status}</span>
              <span className="font-mono font-semibold">
                {row._count._all} ({formatPrice(row._sum.totalPaise ?? 0)})
              </span>
            </div>
          ))}
        </div>

        <div className="app-card space-y-3 p-5">
          <h2 className="text-sm font-semibold">Payments by Channel</h2>
          {byProvider.map((row, idx) => (
            <div key={idx} className="flex items-center justify-between text-xs">
              <span>{row.provider} • {row.status}</span>
              <span className="font-mono font-semibold">
                {formatPrice(row._sum.amountPaise ?? 0)}
              </span>
            </div>
          ))}
        </div>

        <div className="app-card space-y-3 p-5">
          <h2 className="text-sm font-semibold">Top Booked Treatments</h2>
          {topServices.map((row) => (
            <div key={row.serviceName} className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate">{row.serviceName}</span>
              <span className="shrink-0 font-mono font-semibold">{row._count._all}x</span>
            </div>
          ))}
        </div>
      </div>

      <div className="app-card space-y-3 p-5">
        <h2 className="text-sm font-semibold">Security &amp; Operations Audit Log</h2>
        <div className="space-y-2 text-xs">
          {auditLogs.map((log) => (
            <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2 last:border-0">
              <span>
                <strong className="font-mono">{log.action}</strong> • {log.entityType} ({log.entityId})
              </span>
              <span className="text-muted-foreground">
                {log.actor?.name ?? "System"} • {formatDateInZone(log.createdAt)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
