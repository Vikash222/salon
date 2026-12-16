import { Suspense } from "react";
import { ServicesExplorer } from "@/components/customer/services-explorer";
import { Skeleton } from "@/components/ui/skeleton";
import { getSessionUser } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { getPublicCatalog } from "@/server/services/catalog.service";

export default function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; filter?: string }>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Explore Services</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Transparent pricing, clear treatment durations, and live specialist booking.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-72 rounded-2xl" />
            ))}
          </div>
        }
      >
        <ServicesContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ServicesContent({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; filter?: string }>;
}) {
  const [params, catalog, user] = await Promise.all([
    searchParams,
    getPublicCatalog(),
    getSessionUser(),
  ]);

  let favoriteIds: string[] = [];
  if (user) {
    const favs = await prisma.favoriteService.findMany({
      where: { userId: user.id },
      select: { serviceId: true },
    });
    favoriteIds = favs.map((f) => f.serviceId);
  }

  return (
    <ServicesExplorer
      categories={catalog.categories}
      services={catalog.services}
      favoriteIds={favoriteIds}
      initialCategory={params.category}
      initialFilter={params.filter}
    />
  );
}
