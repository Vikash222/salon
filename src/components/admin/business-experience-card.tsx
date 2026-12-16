"use client";

import { Lock, Sparkles, UserCheck, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ImagePickerField } from "@/components/admin/image-picker-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  formatBusinessTypeLabel,
  getAllowedSegments,
  type GenderExperienceItem,
  type SalonBusinessTypeValue,
} from "@/lib/gender";
import { cn } from "@/lib/utils";

const BUSINESS_MODES: Array<{
  value: SalonBusinessTypeValue;
  title: string;
  desc: string;
}> = [
  {
    value: "MEN_ONLY",
    title: "Men Only Salon",
    desc: "Shows only men's grooming, haircuts, beard care, staff & slots.",
  },
  {
    value: "WOMEN_ONLY",
    title: "Women Only Salon",
    desc: "Shows only women's hair, beauty, nails, makeup, staff & slots.",
  },
  {
    value: "UNISEX",
    title: "Unisex Salon",
    desc: "Shows separate Men & Women experiences with independent ON/OFF controls.",
  },
];

function buildDefaultExperience(
  segment: "MEN" | "WOMEN",
  existing?: GenderExperienceItem,
) {
  if (existing) return { ...existing };
  return {
    id: `temp-${segment}`,
    salonId: "",
    segment,
    title: segment,
    subtitle:
      segment === "MEN"
        ? "Haircut, Beard, Grooming & More"
        : "Hair, Beauty, Makeup & More",
    description: "",
    imageUrl:
      segment === "MEN"
        ? "/images/salon/gender-men.png"
        : "/images/salon/gender-women.png",
    isEnabled: true,
    sortOrder: segment === "MEN" ? 1 : 2,
  };
}

export function BusinessExperienceCard({
  isSuperAdmin,
  initialBusinessType,
  initialExperiences,
}: {
  isSuperAdmin: boolean;
  initialBusinessType: SalonBusinessTypeValue;
  initialExperiences: GenderExperienceItem[];
}) {
  const router = useRouter();
  const [businessType, setBusinessType] =
    useState<SalonBusinessTypeValue>(initialBusinessType);
  const [menExp, setMenExp] = useState(() =>
    buildDefaultExperience(
      "MEN",
      initialExperiences.find((e) => e.segment === "MEN"),
    ),
  );
  const [womenExp, setWomenExp] = useState(() =>
    buildDefaultExperience(
      "WOMEN",
      initialExperiences.find((e) => e.segment === "WOMEN"),
    ),
  );
  const [saving, setSaving] = useState(false);

  const previewAllowed = useMemo(
    () => getAllowedSegments(businessType, [menExp, womenExp]),
    [businessType, menExp, womenExp],
  );

  const liveSummary = useMemo(() => {
    if (previewAllowed.length === 2) {
      return "Customer Home displays both MEN and WOMEN category cards.";
    }
    if (previewAllowed[0] === "MEN") {
      return "Customer app shows ONLY Men's services, staff, offers & slots (Women hidden).";
    }
    if (previewAllowed[0] === "WOMEN") {
      return "Customer app shows ONLY Women's services, staff, offers & slots (Men hidden).";
    }
    return "Both categories are OFF — new customer bookings are paused cleanly while past bookings remain accessible.";
  }, [previewAllowed]);

  function handleSelectBusinessType(nextType: SalonBusinessTypeValue) {
    if (!isSuperAdmin) return;
    setBusinessType(nextType);
    if (nextType === "MEN_ONLY") {
      setMenExp((p) => ({ ...p, isEnabled: true }));
      setWomenExp((p) => ({ ...p, isEnabled: false }));
    } else if (nextType === "WOMEN_ONLY") {
      setMenExp((p) => ({ ...p, isEnabled: false }));
      setWomenExp((p) => ({ ...p, isEnabled: true }));
    } else if (!menExp.isEnabled && !womenExp.isEnabled) {
      setMenExp((p) => ({ ...p, isEnabled: true }));
      setWomenExp((p) => ({ ...p, isEnabled: true }));
    }
  }

  async function saveExperienceSettings() {
    if (!isSuperAdmin) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/business-experience", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessType,
          experiences: [
            {
              segment: "MEN",
              title: menExp.title,
              subtitle: menExp.subtitle,
              description: menExp.description ?? "",
              imageUrl: menExp.imageUrl ?? "",
              isEnabled: menExp.isEnabled,
            },
            {
              segment: "WOMEN",
              title: womenExp.title,
              subtitle: womenExp.subtitle,
              description: womenExp.description ?? "",
              imageUrl: womenExp.imageUrl ?? "",
              isEnabled: womenExp.isEnabled,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Could not update category settings");
        return;
      }
      toast.success("Business type & customer experience updated");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {!isSuperAdmin ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-900/20 bg-amber-50 p-4 text-xs text-amber-950">
          <Lock className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-semibold">Super Admin Permission Required</p>
            <p className="mt-0.5">
              Only the <strong>SUPER_ADMIN</strong> role can modify Salon Business Type or turn
              Men/Women customer categories ON or OFF. Active mode:{" "}
              <strong>{formatBusinessTypeLabel(businessType)}</strong>.
            </p>
          </div>
        </div>
      ) : null}

      <div className="app-card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Salon Business Type Setup</h2>
            <p className="text-xs text-muted-foreground">
              Configure this salon as Men Only, Women Only, or Unisex. Existing bookings stay safe.
            </p>
          </div>
          <Badge variant="secondary" className="rounded-full text-xs">
            {formatBusinessTypeLabel(businessType)}
          </Badge>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {BUSINESS_MODES.map((mode) => {
            const active = businessType === mode.value;
            const Icon =
              mode.value === "UNISEX"
                ? Users
                : mode.value === "MEN_ONLY"
                  ? UserCheck
                  : Sparkles;
            return (
              <button
                key={mode.value}
                type="button"
                disabled={!isSuperAdmin}
                onClick={() => handleSelectBusinessType(mode.value)}
                className={cn(
                  "rounded-2xl border p-4 text-left transition-all",
                  active
                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                    : "border-border bg-card hover:bg-secondary/40",
                  !isSuperAdmin && "cursor-not-allowed opacity-70",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <Icon className="size-4 text-foreground" />
                  {active ? (
                    <Badge className="rounded-full text-[10px]">Selected</Badge>
                  ) : null}
                </div>
                <p className="mt-2.5 text-sm font-semibold">{mode.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {mode.desc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="app-card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">
              Customer Experience → Gender Categories
            </h2>
            <p className="text-xs text-muted-foreground">
              Independent ON/OFF controls, labels, and card photography shown on the customer app.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-border/80 bg-muted/40 px-3.5 py-2.5 text-xs text-foreground">
          <strong>Live Customer Behavior:</strong> {liveSummary}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {[
            {
              key: "MEN" as const,
              exp: menExp,
              setExp: setMenExp,
              lockedByType: businessType === "WOMEN_ONLY",
              heading: "MEN CATEGORY",
            },
            {
              key: "WOMEN" as const,
              exp: womenExp,
              setExp: setWomenExp,
              lockedByType: businessType === "MEN_ONLY",
              heading: "WOMEN CATEGORY",
            },
          ].map(({ key, exp, setExp, lockedByType, heading }) => (
            <div
              key={key}
              className={cn(
                "space-y-3.5 rounded-2xl border border-border p-4",
                (!exp.isEnabled || lockedByType) && "bg-muted/25",
              )}
            >
              <div className="flex items-center justify-between gap-3 border-b border-border/70 pb-3">
                <div>
                  <p className="text-sm font-semibold">{heading}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {lockedByType
                      ? `Hidden because salon is ${formatBusinessTypeLabel(businessType)}`
                      : exp.isEnabled
                        ? "ON — Visible & bookable to customers"
                        : "OFF — Hidden from customer browsing & booking"}
                  </p>
                </div>
                <Switch
                  checked={!lockedByType && exp.isEnabled}
                  disabled={!isSuperAdmin || lockedByType}
                  onCheckedChange={(checked) =>
                    setExp((prev) => ({ ...prev, isEnabled: checked }))
                  }
                  aria-label={`Toggle ${heading}`}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Card Title</Label>
                  <Input
                    value={exp.title}
                    disabled={!isSuperAdmin}
                    onChange={(e) =>
                      setExp((p) => ({ ...p, title: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Short Description</Label>
                  <Input
                    value={exp.subtitle}
                    disabled={!isSuperAdmin}
                    onChange={(e) =>
                      setExp((p) => ({ ...p, subtitle: e.target.value }))
                    }
                  />
                </div>
              </div>

              <ImagePickerField
                label={`${key === "MEN" ? "Men" : "Women"} Category Image`}
                value={exp.imageUrl ?? ""}
                onChange={(url) => setExp((p) => ({ ...p, imageUrl: url }))}
                folder="gender-categories"
              />
            </div>
          ))}
        </div>

        {isSuperAdmin ? (
          <div className="flex justify-end pt-1">
            <Button
              type="button"
              onClick={saveExperienceSettings}
              disabled={saving}
              className="rounded-full px-6"
            >
              {saving ? "Saving..." : "Save Business Type & Categories"}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
