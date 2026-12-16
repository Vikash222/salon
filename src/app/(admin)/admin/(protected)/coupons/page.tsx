import { CouponsManagerClient } from "@/components/admin/coupons-manager-client";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default async function AdminCouponsPage() {
  await requirePageAdmin("coupons:manage");
  const coupons = await prisma.coupon.findMany({ orderBy: { createdAt: "desc" } });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Offers &amp; Coupons</h1>
        <p className="text-xs text-muted-foreground">Manage discount codes validated atomically at checkout.</p>
      </div>
      <CouponsManagerClient coupons={coupons} />
    </div>
  );
}
