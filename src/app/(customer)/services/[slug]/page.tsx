import { ArrowLeft, Calendar, Clock, ShieldCheck, Star } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SalonImage } from "@/components/shared/salon-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDuration, formatPrice } from "@/lib/format";
import { getServiceBySlug } from "@/server/services/catalog.service";

export default function ServiceDetailsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-[520px] rounded-2xl" />}>
      <ServiceDetailsContent params={params} />
    </Suspense>
  );
}

async function ServiceDetailsContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const service = await getServiceBySlug(slug);
  if (!service) notFound();

  const effectivePrice = service.discountPricePaise ?? service.pricePaise;
  const hasDiscount =
    service.discountPricePaise !== null && service.discountPricePaise < service.pricePaise;
  const segQuery = `gender=${service.segment.toLowerCase()}`;
  const eligibleStaff = service.staffServices.filter(
    ({ staff }) => staff.segment === service.segment,
  );

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <Link
        href={service.isSegmentAvailable ? `/services?${segQuery}` : "/services"}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" /> Back to Services
      </Link>

      <div className="grid gap-6 md:grid-cols-12">
        <div className="md:col-span-6">
          <div className="app-card relative aspect-[4/3] overflow-hidden">
            <SalonImage
              src={service.imageUrl || "/images/salon/service-hair.png"}
              alt={service.name}
              fill
              priority
              sizes="(max-width: 768px) 100vw, 50vw"
              className="object-cover"
            />
          </div>
        </div>

        <div className="flex flex-col justify-between space-y-5 md:col-span-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="rounded-full">
                {service.segment}
              </Badge>
              <Badge variant="secondary" className="rounded-full">
                {service.category.name}
              </Badge>
              {hasDiscount ? (
                <Badge className="rounded-full bg-accent text-accent-foreground">
                  Special Offer
                </Badge>
              ) : null}
            </div>

            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{service.name}</h1>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <div className="flex items-baseline gap-2 font-mono">
                <span className="text-2xl font-semibold">{formatPrice(effectivePrice)}</span>
                {hasDiscount ? (
                  <span className="text-sm text-muted-foreground line-through">
                    {formatPrice(service.pricePaise)}
                  </span>
                ) : null}
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-medium">
                <Clock className="size-3.5" /> {formatDuration(service.durationMin)}
              </span>
            </div>

            <p className="text-sm leading-relaxed text-muted-foreground">{service.description}</p>
          </div>

          {!service.isSegmentAvailable ? (
            <div className="rounded-2xl border border-amber-900/20 bg-amber-50 p-4 text-xs text-amber-950">
              New bookings for <strong>{service.segment === "MEN" ? "Men's" : "Women's"}</strong>{" "}
              treatments are currently unavailable for this salon.
              <div className="mt-2">
                <Button asChild size="sm" variant="outline" className="rounded-full">
                  <Link href="/services">Browse Available Services</Link>
                </Button>
              </div>
            </div>
          ) : (
            <div className="app-card hidden items-center justify-between gap-4 p-4 md:flex">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="size-4 text-emerald-700" />
                <span>Instant confirmation • Free reschedule up to 4 hrs prior</span>
              </div>
              <Button asChild size="lg" className="rounded-full px-6">
                <Link href={`/book?${segQuery}&service=${service.id}`}>
                  <Calendar className="mr-2 size-4" /> Book Now
                </Link>
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Available Staff */}
      {service.isSegmentAvailable ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight">Available Specialists</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {eligibleStaff.map(({ staff }) => (
              <Link
                key={staff.id}
                href={`/book?${segQuery}&service=${service.id}&staff=${staff.id}`}
                className="app-card flex items-center justify-between gap-3 p-4 transition-colors hover:bg-secondary/40"
              >
                <div className="flex items-center gap-3">
                  <div className="relative size-11 overflow-hidden rounded-full bg-muted">
                    <SalonImage
                      src={staff.avatarUrl || "/images/salon/service-hair.png"}
                      alt={staff.name}
                      fill
                      sizes="44px"
                      className="object-cover"
                    />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">{staff.name}</p>
                    <p className="text-xs text-muted-foreground">{staff.title}</p>
                  </div>
                </div>
                <div className="text-right text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Star className="size-3.5 fill-amber-500 text-amber-500" />
                    {staff.rating.toFixed(1)}
                  </span>
                  <p className="text-[11px] text-muted-foreground">Select</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Service Reviews */}
      {service.reviews.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight">Recent Reviews</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {service.reviews.map((r) => (
              <div key={r.id} className="app-card p-4">
                <div className="mb-1.5 flex items-center gap-0.5">
                  {Array.from({ length: r.rating }).map((_, i) => (
                    <Star key={i} className="size-3.5 fill-amber-500 text-amber-500" />
                  ))}
                </div>
                <p className="text-sm text-foreground/90">&ldquo;{r.comment}&rdquo;</p>
                <p className="mt-2 text-xs font-medium text-muted-foreground">{r.authorName}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Sticky Mobile Action Bar */}
      {service.isSegmentAvailable ? (
        <div className="fixed inset-x-0 bottom-16 z-30 border-t border-border/80 bg-card/95 px-4 py-3 backdrop-blur-xl md:hidden">
          <div className="mx-auto flex max-w-md items-center justify-between gap-3">
            <div>
              <p className="font-mono text-base font-semibold">{formatPrice(effectivePrice)}</p>
              <p className="text-[11px] text-muted-foreground">{formatDuration(service.durationMin)}</p>
            </div>
            <Button asChild size="lg" className="rounded-full px-6">
              <Link href={`/book?${segQuery}&service=${service.id}`}>Book Appointment</Link>
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
