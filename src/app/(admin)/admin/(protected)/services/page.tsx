import { ServicesManagerClient } from "@/components/admin/services-manager-client";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default async function AdminServicesPage() {
  await requirePageAdmin("services:manage");
  const [services, categories] = await Promise.all([
    prisma.service.findMany({
      include: { category: { select: { name: true } } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.serviceCategory.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Services &amp; Categories</h1>
        <p className="text-xs text-muted-foreground">Manage treatments, pricing, duration, and discounts.</p>
      </div>
      <ServicesManagerClient services={services} categories={categories} />
    </div>
  );
}
