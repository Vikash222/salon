"use client";

import { motion } from "framer-motion";
import { CalendarX2, Check, Phone } from "lucide-react";
import Link from "next/link";
import { SalonImage } from "@/components/shared/salon-image";
import { Button } from "@/components/ui/button";
import {
  GENDER_COOKIE_NAME,
  type GenderExperienceItem,
  type GenderSegmentType,
} from "@/lib/gender";
import { cn } from "@/lib/utils";

export function persistGenderPreference(segment: GenderSegmentType) {
  if (typeof document !== "undefined") {
    document.cookie = `${GENDER_COOKIE_NAME}=${segment}; path=/; max-age=2592000; SameSite=Lax`;
  }
  if (typeof window !== "undefined") {
    const url = new URL(window.location.href);
    url.searchParams.set("gender", segment.toLowerCase());
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
  }
}

export function GenderSelectorCards({
  experiences,
  activeSegment,
  onSelect,
}: {
  experiences: GenderExperienceItem[];
  activeSegment: GenderSegmentType;
  onSelect: (seg: GenderSegmentType) => void;
}) {
  return (
    <section aria-label="Select salon experience" className="space-y-2.5">
      <div className="flex items-center justify-between px-0.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Choose Your Experience
        </p>
        <span className="text-[11px] font-medium text-muted-foreground">
          Instant menu switch
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {experiences.map((exp) => {
          const active = activeSegment === exp.segment;
          const fallbackImg =
            exp.segment === "MEN"
              ? "/images/salon/gender-men.png"
              : "/images/salon/gender-women.png";

          return (
            <motion.button
              key={exp.segment}
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => onSelect(exp.segment)}
              aria-pressed={active}
              className={cn(
                "group relative overflow-hidden rounded-2xl border bg-card text-left transition-all duration-200",
                active
                  ? "border-primary ring-2 ring-primary/90 shadow-md"
                  : "border-border/80 opacity-85 hover:opacity-100 hover:border-foreground/30",
              )}
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-muted sm:aspect-[16/8]">
                <SalonImage
                  src={exp.imageUrl || fallbackImg}
                  alt={exp.title}
                  fill
                  priority
                  sizes="(max-width: 768px) 50vw, 480px"
                  className={cn(
                    "object-cover transition-transform duration-500",
                    active ? "scale-[1.03]" : "group-hover:scale-[1.02]",
                  )}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                {active ? (
                  <motion.span
                    layoutId="home-gender-badge"
                    transition={{ type: "spring", stiffness: 450, damping: 32 }}
                    className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-stone-950 shadow-sm"
                  >
                    <Check className="size-3 stroke-[2.5]" />
                    Selected
                  </motion.span>
                ) : null}
                <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
                  <p className="text-base font-semibold tracking-tight text-white sm:text-lg">
                    {exp.title}
                  </p>
                  <p className="mt-0.5 line-clamp-1 text-[11px] text-white/85 sm:text-xs">
                    {exp.subtitle}
                  </p>
                </div>
              </div>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}

export function GenderSegmentPills({
  allowedSegments,
  activeSegment,
  onSelect,
}: {
  allowedSegments: GenderSegmentType[];
  activeSegment: GenderSegmentType;
  onSelect: (seg: GenderSegmentType) => void;
}) {
  if (allowedSegments.length < 2) return null;

  return (
    <div
      role="tablist"
      aria-label="Gender category filter"
      className="inline-flex rounded-full border border-border bg-card p-1 shadow-2xs"
    >
      {allowedSegments.map((seg) => {
        const active = activeSegment === seg;
        return (
          <button
            key={seg}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onSelect(seg)}
            className={cn(
              "rounded-full px-4 py-1.5 text-xs font-semibold transition-all",
              active
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {seg === "MEN" ? "Men" : "Women"}
          </button>
        );
      })}
    </div>
  );
}

export function BookingPausedNotice({
  salonName,
  salonPhone,
}: {
  salonName?: string;
  salonPhone?: string;
}) {
  return (
    <section className="app-card mx-auto max-w-xl space-y-4 p-6 text-center sm:p-8">
      <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-muted text-foreground">
        <CalendarX2 className="size-6" />
      </div>
      <div className="space-y-1.5">
        <h2 className="text-xl font-semibold tracking-tight">
          New Bookings Temporarily Unavailable
        </h2>
        <p className="text-sm text-muted-foreground">
          {salonName ?? "This salon"} is not accepting new online appointments at the moment. Existing appointments remain fully accessible under My Bookings.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
        <Button asChild className="rounded-full px-5">
          <Link href="/my-bookings">View My Bookings</Link>
        </Button>
        {salonPhone ? (
          <Button asChild variant="outline" className="rounded-full px-5">
            <a href={`tel:${salonPhone}`}>
              <Phone className="mr-1.5 size-3.5" /> Call Studio
            </a>
          </Button>
        ) : null}
      </div>
    </section>
  );
}
