import { cookies } from "next/headers";
import { Suspense } from "react";
import { ServicesExplorer } from "@/components/customer/services-explorer";
import { Skeleton } from "@/components/ui/skeleton";
import {
  GENDER_COOKIE_NAME,
  resolvePreferredSegment,
  type GenderSegmentType,
} from "@/lib/gender";
import { getSessionUser } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { getPublicCatalog } from "@/server/services/catalog.service";
import { resolveSalonForRequest } from "@/server/tenant/resolve-salon";

export default function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; filter?: string; gender?: string }>;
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
  searchParams: Promise<{ category?: string; filter?: string; gender?: string }>;
}) {
  const [params, cookieStore, salon, user] = await Promise.all([
    searchParams,
    cookies(),
    resolveSalonForRequest(),
    getSessionUser(),
  ]);

  const catalog = await getPublicCatalog(salon?.id);
  const initialSegment = resolvePreferredSegment({
    requested: params.gender,
    cookieValue: cookieStore.get(GENDER_COOKIE_NAME)?.value,
    allowedSegments: catalog.allowedSegments,
  });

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
      salonName={salon?.name}
      salonPhone={salon?.phone}
      allowedSegments={catalog.allowedSegments}
      initialSegment={initialSegment}
      categories={catalog.categories.map((c) => ({
        id: c.id,
        segment: c.segment as GenderSegmentType,
        name: c.name,
        slug: c.slug,
      }))}
      services={catalog.services.map((s) => ({
        id: s.id,
        segment: s.segment as GenderSegmentType,
        slug: s.slug,
        name: s.name,
        shortDesc: s.shortDesc,
        durationMin: s.durationMin,
        pricePaise: s.pricePaise,
        discountPricePaise: s.discountPricePaise,
        imageUrl: s.imageUrl,
        isFeatured: s.isFeatured,
        isPopular: s.isPopular,
        category: { name: s.category.name },
      }))}
      favoriteIds={favoriteIds}
      initialCategory={params.category}
      initialFilter={params.filter}
    />
  );
}
