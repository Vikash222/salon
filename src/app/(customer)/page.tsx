import { cookies } from "next/headers";
import { Suspense } from "react";
import { HomeExperienceClient } from "@/components/customer/home-experience-client";
import { Skeleton } from "@/components/ui/skeleton";
import {
  GENDER_COOKIE_NAME,
  resolvePreferredSegment,
  type GenderSegmentType,
} from "@/lib/gender";
import { getPublicCatalog } from "@/server/services/catalog.service";
import { getCmsPage } from "@/server/services/cms.service";
import { parseBusinessHours } from "@/server/services/slot-engine";
import { resolveSalonForRequest } from "@/server/tenant/resolve-salon";

export default function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ gender?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
          </div>
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      }
    >
      <HomeContent searchParams={searchParams} />
    </Suspense>
  );
}

async function HomeContent({
  searchParams,
}: {
  searchParams: Promise<{ gender?: string }>;
}) {
  const [params, cookieStore, salon] = await Promise.all([
    searchParams,
    cookies(),
    resolveSalonForRequest(),
  ]);

  const [catalog, homeCms] = await Promise.all([
    getPublicCatalog(salon?.id),
    getCmsPage("home", salon?.id),
  ]);

  const initialSegment = resolvePreferredSegment({
    requested: params.gender,
    cookieValue: cookieStore.get(GENDER_COOKIE_NAME)?.value,
    allowedSegments: catalog.allowedSegments,
  });

  const hours = parseBusinessHours(salon?.businessHours);
  const weekdayOrder = [
    { key: "1", label: "Mon – Fri", sample: hours["1"] },
    { key: "6", label: "Saturday", sample: hours["6"] },
    { key: "0", label: "Sunday", sample: hours["0"] },
  ];

  return (
    <HomeExperienceClient
      salon={
        salon
          ? {
              name: salon.name,
              description: salon.description,
              addressLine1: salon.addressLine1,
              addressLine2: salon.addressLine2,
              city: salon.city,
              state: salon.state,
              postalCode: salon.postalCode,
              phone: salon.phone,
              googleMapsUrl: salon.googleMapsUrl,
            }
          : null
      }
      allowedSegments={catalog.allowedSegments}
      initialSegment={initialSegment}
      genderExperiences={catalog.genderExperiences}
      categories={catalog.categories.map((c) => ({
        id: c.id,
        segment: c.segment as GenderSegmentType,
        name: c.name,
        slug: c.slug,
        imageUrl: c.imageUrl,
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
      staff={catalog.staff.map((m) => ({
        id: m.id,
        segment: m.segment as GenderSegmentType,
        name: m.name,
        title: m.title,
        avatarUrl: m.avatarUrl,
        rating: m.rating,
        experienceYears: m.experienceYears,
      }))}
      coupons={catalog.coupons.map((c) => ({
        id: c.id,
        segment: c.segment as GenderSegmentType,
        code: c.code,
        title: c.title,
        description: c.description,
        discountType: c.discountType,
        discountValue: c.discountValue,
        minOrderPaise: c.minOrderPaise,
      }))}
      reviews={catalog.reviews.map((r) => ({
        id: r.id,
        authorName: r.authorName,
        rating: r.rating,
        comment: r.comment,
        isVerified: r.isVerified,
      }))}
      sections={(homeCms?.sections ?? []).map((sec) => ({
        id: sec.id,
        key: sec.key,
        segment: sec.segment as GenderSegmentType | null,
        title: sec.title,
        subtitle: sec.subtitle,
        badge: sec.badge,
        ctaText: sec.ctaText,
        ctaHref: sec.ctaHref,
        imageUrl: sec.imageUrl,
        data: sec.data,
      }))}
      weekdayOrder={weekdayOrder}
    />
  );
}
