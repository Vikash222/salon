import { CouponsManagerClient } from "@/components/admin/coupons-manager-client";
import type { SalonBusinessTypeValue } from "@/lib/gender";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default async function AdminCouponsPage() {
  const admin = await requirePageAdmin("coupons:manage");
  const [salon, coupons] = await Promise.all([
    prisma.salon.findUnique({
      where: { id: admin.salonId },
      select: { businessType: true },
    }),
    prisma.coupon.findMany({
      where: { salonId: admin.salonId },
      orderBy: [{ segment: "asc" }, { createdAt: "desc" }],
    }),
  ]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Offers &amp; Coupons</h1>
        <p className="text-xs text-muted-foreground">
          Manage Men &amp; Women discount codes validated atomically at checkout.
        </p>
      </div>
      <CouponsManagerClient
        businessType={(salon?.businessType ?? "UNISEX") as SalonBusinessTypeValue}
        coupons={coupons}
      />
    </div>
  );
}
