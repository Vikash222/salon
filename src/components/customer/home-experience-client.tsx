"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Clock, MapPin, Phone, Sparkles, Star, Tag } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CouponCopyPill } from "@/components/customer/coupon-copy-pill";
import {
  BookingPausedNotice,
  GenderSelectorCards,
  persistGenderPreference,
} from "@/components/customer/gender-switcher";
import { InstallPwaBanner } from "@/components/customer/install-pwa-banner";
import { ServiceCard, type ServiceCardData } from "@/components/customer/service-card";
import { EmptyState } from "@/components/shared/empty-state";
import { FadeIn } from "@/components/shared/motion";
import { SalonImage } from "@/components/shared/salon-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import type { GenderExperienceItem, GenderSegmentType } from "@/lib/gender";

interface HomeCategory {
  id: string;
  segment: GenderSegmentType;
  name: string;
  slug: string;
  imageUrl: string | null;
}

interface HomeStaff {
  id: string;
  segment: GenderSegmentType;
  name: string;
  title: string;
  avatarUrl: string | null;
  rating: number;
  experienceYears: number;
}

interface HomeCoupon {
  id: string;
  segment: GenderSegmentType;
  code: string;
  title: string;
  description: string | null;
  discountType: string;
  discountValue: number;
  minOrderPaise: number;
}

interface HomeCmsSection {
  id: string;
  key: string;
  segment: GenderSegmentType | null;
  title: string | null;
  subtitle: string | null;
  badge: string | null;
  ctaText: string | null;
  ctaHref: string | null;
  imageUrl: string | null;
  data: unknown;
}

export function HomeExperienceClient({
  salon,
  allowedSegments,
  initialSegment,
  genderExperiences,
  categories,
  services,
  staff,
  coupons,
  reviews,
  sections,
  weekdayOrder,
}: {
  salon: {
    name: string;
    description: string | null;
    addressLine1: string;
    addressLine2: string | null;
    city: string;
    state: string;
    postalCode: string;
    phone: string;
    googleMapsUrl: string | null;
  } | null;
  allowedSegments: GenderSegmentType[];
  initialSegment: GenderSegmentType | null;
  genderExperiences: GenderExperienceItem[];
  categories: HomeCategory[];
  services: ServiceCardData[];
  staff: HomeStaff[];
  coupons: HomeCoupon[];
  reviews: Array<{ id: string; authorName: string; rating: number; comment: string; isVerified: boolean }>;
  sections: HomeCmsSection[];
  weekdayOrder: Array<{ key: string; label: string; sample?: { isOpen: boolean; open: string; close: string } }>;
}) {
  const [activeSegment, setActiveSegment] = useState<GenderSegmentType | null>(
    initialSegment,
  );

  const visibleExperiences = useMemo(
    () => genderExperiences.filter((e) => allowedSegments.includes(e.segment)),
    [genderExperiences, allowedSegments],
  );

  function selectSegment(seg: GenderSegmentType) {
    setActiveSegment(seg);
    persistGenderPreference(seg);
  }

  const heroSection = sections.find((s) => s.key === "hero");
  const gallerySection = sections.find((s) => s.key === "gallery");
  const galleryImages =
    (gallerySection?.data as { images?: Array<{ url: string; caption: string }> } | null)
      ?.images ?? [];

  const activeExperience = visibleExperiences.find((e) => e.segment === activeSegment);
  const segQuery = activeSegment ? `?gender=${activeSegment.toLowerCase()}` : "";

  const segmentCategories = useMemo(
    () => categories.filter((c) => c.segment === activeSegment),
    [categories, activeSegment],
  );
  const segmentServices = useMemo(
    () => services.filter((s) => s.segment === activeSegment),
    [services, activeSegment],
  );
  const featuredServices = useMemo(
    () => segmentServices.filter((s) => s.isFeatured).slice(0, 4),
    [segmentServices],
  );
  const popularServices = useMemo(
    () => segmentServices.filter((s) => s.isPopular).slice(0, 4),
    [segmentServices],
  );
  const segmentStaff = useMemo(
    () => staff.filter((m) => m.segment === activeSegment),
    [staff, activeSegment],
  );
  const segmentCoupons = useMemo(
    () => coupons.filter((c) => c.segment === activeSegment),
    [coupons, activeSegment],
  );

  const offerSection = useMemo(() => {
    if (!activeSegment) return null;
    return (
      sections.find(
        (s) =>
          s.segment === activeSegment ||
          (activeSegment === "MEN" && s.key === "special_offer_men") ||
          (activeSegment === "WOMEN" && s.key === "special_offer"),
      ) ?? null
    );
  }, [sections, activeSegment]);

  const offerData = (offerSection?.data as { couponCode?: string } | null) ?? {};

  return (
    <div className="space-y-8">
      <InstallPwaBanner />

      {allowedSegments.length === 0 || !activeSegment ? (
        <BookingPausedNotice salonName={salon?.name} salonPhone={salon?.phone} />
      ) : (
        <>
          {/* Category Switcher (Swiggy/Zomato-style Cards when both ON, clean badge when single mode) */}
          {visibleExperiences.length >= 2 ? (
            <GenderSelectorCards
              experiences={visibleExperiences}
              activeSegment={activeSegment}
              onSelect={selectSegment}
            />
          ) : activeExperience ? (
            <div className="flex items-center justify-between rounded-2xl border border-border/80 bg-card px-4 py-2.5">
              <div className="flex items-center gap-2.5">
                <Badge className="rounded-full text-[11px]">{activeExperience.title}</Badge>
                <span className="text-xs text-muted-foreground">{activeExperience.subtitle}</span>
              </div>
            </div>
          ) : null}

          <AnimatePresence mode="wait">
            <motion.div
              key={activeSegment}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-8"
            >
              {/* Hero Card */}
              <FadeIn>
                <section className="app-card overflow-hidden p-3 sm:p-4">
                  <div className="grid gap-5 md:grid-cols-12 md:items-center">
                    <div className="space-y-4 px-2 py-2 sm:px-3 md:col-span-6">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="secondary"
                          className="rounded-full bg-secondary px-3 py-1 text-xs font-medium"
                        >
                          {heroSection?.badge ||
                            `${salon?.addressLine2 ?? "Studio"} • ${salon?.city ?? "Bengaluru"}`}
                        </Badge>
                        <Badge variant="outline" className="rounded-full text-[11px]">
                          {activeExperience?.title ?? activeSegment} Studio
                        </Badge>
                      </div>
                      <h1 className="text-3xl font-semibold leading-[1.12] tracking-tight sm:text-4xl">
                        {heroSection?.title || "Effortless rituals, booked in seconds."}
                      </h1>
                      <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                        {activeExperience?.description ||
                          heroSection?.subtitle ||
                          salon?.description ||
                          "Precision hair artistry, clinical skin care, and live specialist slots."}
                      </p>
                      <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        <Button asChild size="lg" className="rounded-full px-6">
                          <Link href={`/book${segQuery}`}>
                            {heroSection?.ctaText || "Book Appointment"}
                            <ArrowRight className="ml-2 size-4" />
                          </Link>
                        </Button>
                        <Button asChild variant="outline" size="lg" className="rounded-full px-5">
                          <Link href={`/services${segQuery}`}>Explore Services</Link>
                        </Button>
                      </div>
                    </div>

                    <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-muted md:col-span-6 md:aspect-[4/3]">
                      <SalonImage
                        src={
                          activeExperience?.imageUrl ||
                          heroSection?.imageUrl ||
                          "/images/salon/hero-interior.png"
                        }
                        alt={activeExperience?.title || salon?.name || "Salon studio"}
                        fill
                        priority
                        sizes="(max-width: 768px) 100vw, 50vw"
                        className="object-cover"
                      />
                    </div>
                  </div>
                </section>
              </FadeIn>

              {/* Category Quick Chips */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold tracking-tight">
                    {activeSegment === "MEN" ? "Men's Categories" : "Women's Categories"}
                  </h2>
                  <Link
                    href={`/services${segQuery}`}
                    className="text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    See all
                  </Link>
                </div>
                {segmentCategories.length === 0 ? (
                  <EmptyState
                    icon={Sparkles}
                    title="No categories configured yet"
                    description="Check back soon or contact the studio concierge."
                  />
                ) : (
                  <div className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:px-0">
                    {segmentCategories.map((cat) => (
                      <Link
                        key={cat.id}
                        href={`/services${segQuery}&category=${cat.slug}`}
                        className="app-card flex shrink-0 items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-secondary/60 sm:shrink"
                      >
                        <div className="relative size-10 shrink-0 overflow-hidden rounded-xl bg-muted">
                          <SalonImage
                            src={cat.imageUrl || "/images/salon/service-hair.png"}
                            alt={cat.name}
                            fill
                            sizes="40px"
                            className="object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{cat.name}</p>
                          <p className="truncate text-[11px] text-muted-foreground">Explore</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </section>

              {/* Segment-Specific Special Offer & Coupons */}
              {offerSection || segmentCoupons.length > 0 ? (
                <section className="space-y-3">
                  {offerSection ? (
                    <div className="rounded-2xl border border-amber-900/15 bg-accent/55 p-4 sm:p-5">
                      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent-foreground">
                            <Sparkles className="size-3.5" />
                            <span>{offerSection.badge || "Special Privilege"}</span>
                          </div>
                          <h2 className="text-lg font-semibold tracking-tight">{offerSection.title}</h2>
                          <p className="text-xs text-muted-foreground sm:text-sm">
                            {offerSection.subtitle}
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          {offerData.couponCode ? <CouponCopyPill code={offerData.couponCode} /> : null}
                          <Button asChild size="sm" className="rounded-full px-4">
                            <Link href={`/book${segQuery}`}>
                              {offerSection.ctaText || "Book Now"}
                            </Link>
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {segmentCoupons.length > 0 ? (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {segmentCoupons.map((c) => (
                        <div
                          key={c.id}
                          className="app-card flex items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 text-xs font-semibold">
                              <Tag className="size-3.5 text-amber-700" />
                              <span className="truncate">{c.title}</span>
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {c.discountType === "PERCENT"
                                ? `${c.discountValue}% off`
                                : `${formatPrice(c.discountValue)} off`}{" "}
                              • Min {formatPrice(c.minOrderPaise)}
                            </p>
                          </div>
                          <CouponCopyPill code={c.code} />
                        </div>
                      ))}
                    </div>
                  ) : null}
                </section>
              ) : null}

              {/* Featured Services */}
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-semibold tracking-tight">Featured Treatments</h2>
                    <p className="text-xs text-muted-foreground">
                      Curated {activeSegment === "MEN" ? "men's grooming" : "women's signature"} appointments
                    </p>
                  </div>
                  <Button asChild variant="ghost" size="sm" className="rounded-full">
                    <Link href={`/services${segQuery}`}>View all</Link>
                  </Button>
                </div>
                {featuredServices.length === 0 ? (
                  <EmptyState
                    icon={Sparkles}
                    title="Services coming soon"
                    description="Check the full menu or try another category."
                  />
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {featuredServices.map((service) => (
                      <ServiceCard key={service.id} service={service} compact />
                    ))}
                  </div>
                )}
              </section>

              {/* Popular Services */}
              {popularServices.length > 0 ? (
                <section className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-xl font-semibold tracking-tight">Most Booked</h2>
                      <p className="text-xs text-muted-foreground">
                        {activeSegment === "MEN" ? "Men's top picks" : "Women's favorites"} this week
                      </p>
                    </div>
                    <Button asChild variant="ghost" size="sm" className="rounded-full">
                      <Link href={`/services${segQuery}&filter=popular`}>Browse</Link>
                    </Button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {popularServices.map((service) => (
                      <ServiceCard key={service.id} service={service} />
                    ))}
                  </div>
                </section>
              ) : null}

              {/* Specialists / Artisans */}
              <section className="space-y-4">
                <div>
                  <h2 className="text-xl font-semibold tracking-tight">
                    {activeSegment === "MEN" ? "Men's Specialists" : "Women's Artisans"}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Select a preferred specialist or match automatically
                  </p>
                </div>
                {segmentStaff.length === 0 ? (
                  <EmptyState
                    icon={Sparkles}
                    title="Specialists updating"
                    description="Please try again shortly or call our concierge."
                  />
                ) : (
                  <div className="no-scrollbar -mx-4 flex gap-3.5 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:px-0">
                    {segmentStaff.map((member) => (
                      <Link
                        key={member.id}
                        href={`/book${segQuery}&staff=${member.id}`}
                        className="app-card flex w-56 shrink-0 flex-col justify-between p-4 transition-colors hover:bg-secondary/40 sm:w-auto"
                      >
                        <div className="flex items-center gap-3">
                          <div className="relative size-12 shrink-0 overflow-hidden rounded-full bg-muted">
                            <SalonImage
                              src={member.avatarUrl || "/images/salon/service-hair.png"}
                              alt={member.name}
                              fill
                              sizes="48px"
                              className="object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{member.name}</p>
                            <p className="truncate text-xs text-muted-foreground">{member.title}</p>
                          </div>
                        </div>
                        <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2.5 text-xs">
                          <span className="flex items-center gap-1 font-medium">
                            <Star className="size-3.5 fill-amber-500 text-amber-500" />
                            {member.rating.toFixed(1)}
                          </span>
                          <span className="text-muted-foreground">{member.experienceYears}+ yrs</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            </motion.div>
          </AnimatePresence>
        </>
      )}

      {/* Gallery */}
      {galleryImages.length > 0 ? (
        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">
              {gallerySection?.title || "Inside the Studio"}
            </h2>
            <p className="text-xs text-muted-foreground">{gallerySection?.subtitle}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {galleryImages.map((img, i) => (
              <div key={i} className="app-card relative aspect-square overflow-hidden">
                <SalonImage
                  src={img.url}
                  alt={img.caption}
                  fill
                  sizes="(max-width: 768px) 50vw, 25vw"
                  className="object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-2.5">
                  <p className="text-[11px] font-medium text-white">{img.caption}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Reviews */}
      {reviews.length > 0 ? (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold tracking-tight">Guest Notes</h2>
          <div className="grid gap-3.5 sm:grid-cols-3">
            {reviews.slice(0, 3).map((review) => (
              <article key={review.id} className="app-card flex flex-col justify-between p-4">
                <div>
                  <div className="mb-2 flex items-center gap-0.5">
                    {Array.from({ length: review.rating }).map((_, idx) => (
                      <Star key={idx} className="size-3.5 fill-amber-500 text-amber-500" />
                    ))}
                  </div>
                  <p className="text-sm leading-relaxed text-foreground/90">
                    &ldquo;{review.comment}&rdquo;
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{review.authorName}</span>
                  {review.isVerified ? (
                    <Badge variant="secondary" className="rounded-full text-[10px]">
                      Verified Guest
                    </Badge>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {/* Salon Location & Hours */}
      {salon ? (
        <section className="app-card grid gap-6 p-5 sm:grid-cols-2 sm:p-6">
          <div className="space-y-3">
            <h2 className="text-lg font-semibold tracking-tight">Visit {salon.name}</h2>
            <div className="space-y-2 text-sm text-muted-foreground">
              <p className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 size-4 shrink-0 text-foreground" />
                <span>
                  {salon.addressLine1}
                  {salon.addressLine2 ? `, ${salon.addressLine2}` : ""}, {salon.city},{" "}
                  {salon.state} {salon.postalCode}
                </span>
              </p>
              <p className="flex items-center gap-2.5">
                <Phone className="size-4 shrink-0 text-foreground" />
                <a href={`tel:${salon.phone}`} className="hover:text-foreground">
                  {salon.phone}
                </a>
              </p>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {salon.googleMapsUrl ? (
                <Button asChild variant="outline" size="sm" className="rounded-full">
                  <a href={salon.googleMapsUrl} target="_blank" rel="noreferrer">
                    Open Maps
                  </a>
                </Button>
              ) : null}
              {allowedSegments.length > 0 ? (
                <Button asChild size="sm" className="rounded-full">
                  <Link href={`/book${segQuery}`}>Reserve Slot</Link>
                </Button>
              ) : null}
            </div>
          </div>

          <div className="space-y-2.5 border-t border-border/60 pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Clock className="size-4" /> Studio Hours
            </h3>
            <dl className="space-y-1.5 text-sm">
              {weekdayOrder.map((row) => (
                <div key={row.key} className="flex items-center justify-between text-muted-foreground">
                  <dt>{row.label}</dt>
                  <dd className="font-mono text-xs text-foreground">
                    {row.sample?.isOpen ? `${row.sample.open} – ${row.sample.close}` : "Closed"}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      ) : null}
    </div>
  );
}
