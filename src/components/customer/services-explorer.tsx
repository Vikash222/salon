"use client";

import { Search, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import {
  BookingPausedNotice,
  GenderSegmentPills,
  persistGenderPreference,
} from "@/components/customer/gender-switcher";
import { ServiceCard, type ServiceCardData } from "@/components/customer/service-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Input } from "@/components/ui/input";
import type { GenderSegmentType } from "@/lib/gender";
import { cn } from "@/lib/utils";

interface CategoryItem {
  id: string;
  segment: GenderSegmentType;
  name: string;
  slug: string;
}

export function ServicesExplorer({
  salonName,
  salonPhone,
  allowedSegments,
  initialSegment,
  categories,
  services,
  favoriteIds,
  initialCategory,
  initialFilter,
}: {
  salonName?: string;
  salonPhone?: string;
  allowedSegments: GenderSegmentType[];
  initialSegment: GenderSegmentType | null;
  categories: CategoryItem[];
  services: ServiceCardData[];
  favoriteIds: string[];
  initialCategory?: string;
  initialFilter?: string;
}) {
  const [activeSegment, setActiveSegment] = useState<GenderSegmentType | null>(
    initialSegment,
  );
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState(() => {
    if (!initialCategory || !initialSegment) return "all";
    const belongs = categories.some(
      (c) => c.slug === initialCategory && c.segment === initialSegment,
    );
    return belongs ? initialCategory : "all";
  });
  const [onlyPopular, setOnlyPopular] = useState(initialFilter === "popular");

  const favSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const segmentCategories = useMemo(
    () => (activeSegment ? categories.filter((c) => c.segment === activeSegment) : []),
    [categories, activeSegment],
  );

  const filtered = useMemo(() => {
    if (!activeSegment) return [];
    const q = query.trim().toLowerCase();
    return services.filter((svc) => {
      if (svc.segment !== activeSegment) return false;
      if (activeCategory !== "all" && svc.category?.name) {
        const matchCat = segmentCategories.find((c) => c.slug === activeCategory);
        if (matchCat && svc.category.name !== matchCat.name) return false;
      }
      if (onlyPopular && !svc.isPopular) return false;
      if (q) {
        const hay = `${svc.name} ${svc.shortDesc ?? ""} ${svc.category?.name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [services, segmentCategories, activeSegment, activeCategory, onlyPopular, query]);

  if (allowedSegments.length === 0 || !activeSegment) {
    return <BookingPausedNotice salonName={salonName} salonPhone={salonPhone} />;
  }

  function handleSegmentSwitch(seg: GenderSegmentType) {
    setActiveSegment(seg);
    setActiveCategory("all");
    persistGenderPreference(seg);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <GenderSegmentPills
          allowedSegments={allowedSegments}
          activeSegment={activeSegment}
          onSelect={handleSegmentSwitch}
        />
        <span className="text-xs text-muted-foreground">
          Showing {filtered.length} {activeSegment === "MEN" ? "men's" : "women's"} treatment
          {filtered.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            activeSegment === "MEN"
              ? "Search haircut, beard sculpt, detox facial..."
              : "Search hair artistry, botanical facial, manicure..."
          }
          className="h-11 rounded-2xl bg-card pl-10 text-sm shadow-2xs"
        />
      </div>

      <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        <button
          type="button"
          onClick={() => setActiveCategory("all")}
          className={cn(
            "shrink-0 rounded-full px-4 py-1.5 text-xs font-medium transition-colors",
            activeCategory === "all"
              ? "bg-primary text-primary-foreground"
              : "border border-border bg-card text-muted-foreground hover:text-foreground",
          )}
        >
          All Treatments
        </button>
        {segmentCategories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setActiveCategory(cat.slug)}
            className={cn(
              "shrink-0 rounded-full px-4 py-1.5 text-xs font-medium transition-colors",
              activeCategory === cat.slug
                ? "bg-primary text-primary-foreground"
                : "border border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {cat.name}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setOnlyPopular((v) => !v)}
          className={cn(
            "shrink-0 rounded-full px-4 py-1.5 text-xs font-medium transition-colors",
            onlyPopular
              ? "bg-accent text-accent-foreground"
              : "border border-border bg-card text-muted-foreground hover:text-foreground",
          )}
        >
          Popular
        </button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No matching treatments"
          description="Try clearing your search or selecting another category."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((service) => (
            <ServiceCard
              key={service.id}
              service={service}
              initialFavorited={favSet.has(service.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
