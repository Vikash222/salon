"use client";

import type { GenderSegmentType, SalonBusinessTypeValue } from "@/lib/gender";
import { cn } from "@/lib/utils";

export function SegmentFilterPills({
  value,
  onChange,
  businessType = "UNISEX",
}: {
  value: "ALL" | GenderSegmentType;
  onChange: (next: "ALL" | GenderSegmentType) => void;
  businessType?: SalonBusinessTypeValue;
}) {
  const options: Array<{ value: "ALL" | GenderSegmentType; label: string }> =
    businessType === "MEN_ONLY"
      ? [
          { value: "ALL", label: "All" },
          { value: "MEN", label: "Men" },
        ]
      : businessType === "WOMEN_ONLY"
        ? [
            { value: "ALL", label: "All" },
            { value: "WOMEN", label: "Women" },
          ]
        : [
            { value: "ALL", label: "All" },
            { value: "MEN", label: "Men" },
            { value: "WOMEN", label: "Women" },
          ];

  return (
    <div className="inline-flex rounded-full border border-border bg-card p-1 text-xs">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={cn(
            "rounded-full px-3 py-1 font-medium transition-colors",
            value === opt.value
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
