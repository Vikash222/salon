import { PaymentsManagerClient } from "@/components/admin/payments-manager-client";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default async function AdminPaymentsPage() {
  const admin = await requirePageAdmin("payments:manage");
  const payments = await prisma.payment.findMany({
    where: { appointment: { salonId: admin.salonId } },
    include: { appointment: { select: { bookingCode: true, customerName: true } } },
    orderBy: { createdAt: "desc" },
    take: 150,
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Payments &amp; Refunds</h1>
        <p className="text-xs text-muted-foreground">Track Razorpay &amp; desk transactions and issue refunds.</p>
      </div>
      <PaymentsManagerClient
        payments={payments.map((p) => ({ ...p, createdAt: p.createdAt.toISOString() }))}
      />
    </div>
  );
}
