import { ServicesManagerClient } from "@/components/admin/services-manager-client";
import type { SalonBusinessTypeValue } from "@/lib/gender";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default async function AdminServicesPage() {
  const admin = await requirePageAdmin("services:manage");
  const [salon, services, categories] = await Promise.all([
    prisma.salon.findUnique({
      where: { id: admin.salonId },
      select: { businessType: true },
    }),
    prisma.service.findMany({
      where: { salonId: admin.salonId },
      include: { category: { select: { name: true, segment: true } } },
      orderBy: [{ segment: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.serviceCategory.findMany({
      where: { salonId: admin.salonId },
      orderBy: [{ segment: "asc" }, { sortOrder: "asc" }],
    }),
  ]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Services &amp; Categories</h1>
        <p className="text-xs text-muted-foreground">
          Manage Men &amp; Women treatments, categories, pricing, durations, and discounts.
        </p>
      </div>
      <ServicesManagerClient
        businessType={(salon?.businessType ?? "UNISEX") as SalonBusinessTypeValue}
        services={services}
        categories={categories}
      />
    </div>
  );
}
