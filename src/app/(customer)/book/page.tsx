import { Suspense } from "react";
import { BookingWizard } from "@/components/customer/booking-wizard";
import { Skeleton } from "@/components/ui/skeleton";
import { getSessionUser } from "@/server/auth/session";
import { getPublicCatalog, getPublicSalonProfile } from "@/server/services/catalog.service";
import { getEffectiveRazorpayConfig } from "@/server/services/integration-config.service";
import { parseBusinessHours } from "@/server/services/slot-engine";

export default function BookPage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string; staff?: string }>;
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
  searchParams: Promise<{ service?: string; staff?: string }>;
}) {
  const [params, salon, catalog, user, rzpCfg] = await Promise.all([
    searchParams,
    getPublicSalonProfile(),
    getPublicCatalog(),
    getSessionUser(),
    getEffectiveRazorpayConfig(),
  ]);

  if (!salon) return null;

  return (
    <BookingWizard
      services={catalog.services.map((s) => ({
        id: s.id,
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
        name: m.name,
        title: m.title,
        specialty: m.specialty,
        rating: m.rating,
        avatarUrl: m.avatarUrl,
        serviceIds: m.services.map((ms) => ms.serviceId),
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
      initialServiceId={params.service}
      initialStaffId={params.staff}
      initialUser={
        user ? { name: user.name, email: user.email, phone: user.phone } : null
      }
      razorpayConfigured={rzpCfg.isConfigured}
    />
  );
}
