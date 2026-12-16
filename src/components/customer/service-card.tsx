"use client";

import { ArrowUpRight, Clock, Heart } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { SalonImage } from "@/components/shared/salon-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDuration, formatPrice } from "@/lib/format";
import type { GenderSegmentType } from "@/lib/gender";
import { cn } from "@/lib/utils";

export interface ServiceCardData {
  id: string;
  segment?: GenderSegmentType;
  slug: string;
  name: string;
  shortDesc: string | null;
  durationMin: number;
  pricePaise: number;
  discountPricePaise: number | null;
  imageUrl: string | null;
  isFeatured?: boolean;
  isPopular?: boolean;
  category?: { name: string };
}

export function ServiceCard({
  service,
  initialFavorited = false,
  compact = false,
}: {
  service: ServiceCardData;
  initialFavorited?: boolean;
  compact?: boolean;
}) {
  const [favorited, setFavorited] = useState(initialFavorited);
  const [savingFav, setSavingFav] = useState(false);

  const effectivePrice = service.discountPricePaise ?? service.pricePaise;
  const hasDiscount =
    service.discountPricePaise !== null && service.discountPricePaise < service.pricePaise;
  const genderQuery = service.segment ? `gender=${service.segment.toLowerCase()}` : "";
  const detailHref = genderQuery
    ? `/services/${service.slug}?${genderQuery}`
    : `/services/${service.slug}`;
  const bookHref = genderQuery
    ? `/book?${genderQuery}&service=${service.id}`
    : `/book?service=${service.id}`;

  async function toggleFavorite(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (savingFav) return;
    setSavingFav(true);
    try {
      const res = await fetch("/api/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceId: service.id }),
      });
      if (res.status === 401) {
        toast.info("Sign in to save favorite services");
        return;
      }
      if (!res.ok) throw new Error("Failed");
      const data = (await res.json()) as { favorited: boolean };
      setFavorited(data.favorited);
      toast.success(data.favorited ? "Saved to favorites" : "Removed from favorites");
    } catch {
      toast.error("Could not update favorite");
    } finally {
      setSavingFav(false);
    }
  }

  return (
    <article className="app-card group flex flex-col overflow-hidden transition-shadow hover:shadow-md">
      <Link href={detailHref} className="relative block aspect-[4/3] overflow-hidden bg-muted">
        <SalonImage
          src={service.imageUrl || "/images/salon/service-hair.png"}
          alt={service.name}
          fill
          sizes="(max-width: 768px) 85vw, 33vw"
          className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
        <div className="absolute left-3 top-3 flex items-center gap-1.5">
          {service.category ? (
            <Badge variant="secondary" className="rounded-full bg-white/90 text-[11px] font-medium backdrop-blur-sm">
              {service.category.name}
            </Badge>
          ) : null}
          {hasDiscount ? (
            <Badge className="rounded-full bg-accent text-[11px] font-semibold text-accent-foreground">
              Save {Math.round(((service.pricePaise - effectivePrice) / service.pricePaise) * 100)}%
            </Badge>
          ) : null}
        </div>
        <button
          type="button"
          onClick={toggleFavorite}
          aria-label={favorited ? "Remove from favorites" : "Add to favorites"}
          className="absolute right-3 top-3 flex size-8 items-center justify-center rounded-full bg-white/90 text-foreground shadow-xs backdrop-blur-sm transition-transform active:scale-90"
        >
          <Heart className={cn("size-4", favorited && "fill-rose-600 text-rose-600")} />
        </button>
      </Link>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <Link href={detailHref} className="group/title flex items-start justify-between gap-2">
            <h3 className="text-base font-semibold leading-snug tracking-tight group-hover/title:underline">
              {service.name}
            </h3>
            <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          </Link>
          {!compact && service.shortDesc ? (
            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
              {service.shortDesc}
            </p>
          ) : null}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/60 pt-3">
          <div>
            <div className="flex items-baseline gap-1.5 font-mono">
              <span className="text-sm font-semibold text-foreground">{formatPrice(effectivePrice)}</span>
              {hasDiscount ? (
                <span className="text-xs text-muted-foreground line-through">
                  {formatPrice(service.pricePaise)}
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
              <Clock className="size-3" /> {formatDuration(service.durationMin)}
            </p>
          </div>

          <Button asChild size="sm" className="rounded-full px-4">
            <Link href={bookHref}>Book</Link>
          </Button>
        </div>
      </div>
    </article>
  );
}
