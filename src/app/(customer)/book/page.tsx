import { cookies } from "next/headers";
import { Suspense } from "react";
import { BookingWizard } from "@/components/customer/booking-wizard";
import { BookingPausedNotice } from "@/components/customer/gender-switcher";
import { Skeleton } from "@/components/ui/skeleton";
import {
  GENDER_COOKIE_NAME,
  resolvePreferredSegment,
  type GenderSegmentType,
} from "@/lib/gender";
import { getSessionUser } from "@/server/auth/session";
import { getPublicCatalog } from "@/server/services/catalog.service";
import { getEffectiveRazorpayConfig } from "@/server/services/integration-config.service";
import { parseBusinessHours } from "@/server/services/slot-engine";
import { resolveSalonForRequest } from "@/server/tenant/resolve-salon";

export default function BookPage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string; staff?: string; gender?: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto h-[540px] max-w-2xl rounded-2xl" />}>
      <BookContent searchParams={searchParams} />
    </Suspense>
  );
}

async function BookContent({
  searchParams,
}: {
  searchParams: Promise<{ service?: string; staff?: string; gender?: string }>;
}) {
  const [params, cookieStore, salon, user] = await Promise.all([
    searchParams,
    cookies(),
    resolveSalonForRequest(),
    getSessionUser(),
  ]);

  if (!salon) return null;

  const [catalog, rzpCfg] = await Promise.all([
    getPublicCatalog(salon.id),
    getEffectiveRazorpayConfig(salon.id),
  ]);

  if (catalog.allowedSegments.length === 0) {
    return <BookingPausedNotice salonName={salon.name} salonPhone={salon.phone} />;
  }

  const matchedService = params.service
    ? catalog.services.find(
        (s) =>
          s.id === params.service &&
          catalog.allowedSegments.includes(s.segment as GenderSegmentType),
      )
    : undefined;

  const matchedStaff = params.staff
    ? catalog.staff.find(
        (m) =>
          m.id === params.staff &&
          catalog.allowedSegments.includes(m.segment as GenderSegmentType),
      )
    : undefined;

  const initialSegment =
    (matchedService?.segment as GenderSegmentType | undefined) ??
    (matchedStaff?.segment as GenderSegmentType | undefined) ??
    resolvePreferredSegment({
      requested: params.gender,
      cookieValue: cookieStore.get(GENDER_COOKIE_NAME)?.value,
      allowedSegments: catalog.allowedSegments,
    }) ??
    catalog.allowedSegments[0];

  // Never pre-select a staff member from a different Men/Women segment
  const validInitialStaffId =
    matchedStaff && matchedStaff.segment === initialSegment ? matchedStaff.id : undefined;

  return (
    <BookingWizard
      allowedSegments={catalog.allowedSegments}
      initialSegment={initialSegment}
      services={catalog.services.map((s) => ({
        id: s.id,
        segment: s.segment as GenderSegmentType,
        name: s.name,
        shortDesc: s.shortDesc,
        durationMin: s.durationMin,
        pricePaise: s.pricePaise,
        discountPricePaise: s.discountPricePaise,
        imageUrl: s.imageUrl,
        category: { id: s.category.id, name: s.category.name },
        staffIds: s.staffServices.map((ss) => ss.staffId),
      }))}
      staff={catalog.staff.map((m) => ({
        id: m.id,
        segment: m.segment as GenderSegmentType,
        name: m.name,
        title: m.title,
        specialty: m.specialty,
        rating: m.rating,
        avatarUrl: m.avatarUrl,
        serviceIds: m.services.map((ms) => ms.serviceId),
      }))}
      coupons={catalog.coupons.map((c) => ({
        code: c.code,
        title: c.title,
        segment: c.segment as GenderSegmentType,
      }))}
      salon={{
        name: salon.name,
        timezone: salon.timezone,
        advanceBookingDays: salon.advanceBookingDays,
        allowAdvancePayment: salon.allowAdvancePayment,
        advancePaymentPercent: salon.advancePaymentPercent,
        allowPayAtSalon: salon.allowPayAtSalon,
        businessHours: parseBusinessHours(salon.businessHours),
      }}
      initialServiceId={matchedService?.id}
      initialStaffId={validInitialStaffId}
      initialUser={
        user ? { name: user.name, email: user.email, phone: user.phone } : null
      }
      razorpayConfigured={rzpCfg.isConfigured}
    />
  );
}
