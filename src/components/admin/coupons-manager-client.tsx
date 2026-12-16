"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { SegmentFilterPills } from "@/components/admin/segment-filter-pills";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatPrice } from "@/lib/format";
import type { GenderSegmentType, SalonBusinessTypeValue } from "@/lib/gender";

interface CouponRow {
  id: string;
  segment: GenderSegmentType;
  code: string;
  title: string;
  discountType: string;
  discountValue: number;
  minOrderPaise: number;
  usedCount: number;
  usageLimit: number | null;
  isActive: boolean;
}

export function CouponsManagerClient({
  coupons,
  businessType = "UNISEX",
}: {
  coupons: CouponRow[];
  businessType?: SalonBusinessTypeValue;
}) {
  const router = useRouter();
  const defaultSegment: GenderSegmentType =
    businessType === "MEN_ONLY" ? "MEN" : "WOMEN";
  const [segmentFilter, setSegmentFilter] = useState<"ALL" | GenderSegmentType>("ALL");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    segment: defaultSegment,
    code: "",
    title: "",
    discountType: "PERCENT" as "PERCENT" | "FLAT",
    discountValue: 15,
    minOrderInr: 1000,
    maxDiscountInr: "500",
    usageLimit: "100",
  });

  const visibleCoupons = useMemo(
    () =>
      segmentFilter === "ALL"
        ? coupons
        : coupons.filter((c) => c.segment === segmentFilter),
    [coupons, segmentFilter],
  );

  async function saveCoupon() {
    const res = await fetch("/api/admin/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        maxDiscountInr: form.maxDiscountInr ? Number(form.maxDiscountInr) : null,
        usageLimit: form.usageLimit ? Number(form.usageLimit) : null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error?.message || "Could not save coupon");
      return;
    }
    toast.success("Coupon created");
    setOpen(false);
    router.refresh();
  }

  async function deleteCoupon(id: string) {
    await fetch("/api/admin/coupons", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    toast.success("Coupon deleted");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentFilterPills
          value={segmentFilter}
          onChange={setSegmentFilter}
          businessType={businessType}
        />
        <Button
          size="sm"
          className="rounded-full"
          onClick={() => {
            setForm((p) => ({
              ...p,
              segment: segmentFilter === "ALL" ? defaultSegment : segmentFilter,
            }));
            setOpen(true);
          }}
        >
          <Plus className="mr-1 size-3.5" /> New Coupon
        </Button>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {visibleCoupons.map((c) => (
          <div key={c.id} className="app-card flex items-start justify-between p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-semibold">{c.code}</span>
                <Badge variant="outline" className="rounded-full text-[10px]">
                  {c.segment}
                </Badge>
                <Badge variant={c.isActive ? "default" : "secondary"} className="rounded-full text-[10px]">
                  {c.isActive ? "Active" : "Inactive"}
                </Badge>
              </div>
              <p className="text-xs font-medium">{c.title}</p>
              <p className="text-xs text-muted-foreground">
                {c.discountType === "PERCENT"
                  ? `${c.discountValue}% off`
                  : `${formatPrice(c.discountValue)} off`}{" "}
                • Min {formatPrice(c.minOrderPaise)}
              </p>
              <p className="font-mono text-[11px] text-muted-foreground">
                Used: {c.usedCount}
                {c.usageLimit ? ` / ${c.usageLimit}` : ""}
              </p>
            </div>
            <Button variant="ghost" size="icon" onClick={() => deleteCoupon(c.id)} aria-label="Delete coupon">
              <Trash2 className="size-4 text-muted-foreground" />
            </Button>
          </div>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle>Create Promotional Coupon</DialogTitle></DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="space-y-1">
              <Label>Gender Experience</Label>
              <Select value={form.segment} onValueChange={(v) => setForm((p) => ({ ...p, segment: v as GenderSegmentType }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="MEN">MEN</SelectItem>
                  <SelectItem value="WOMEN">WOMEN</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Code</Label>
                <Input value={form.code} onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))} placeholder="FESTIVE20" />
              </div>
              <div className="space-y-1">
                <Label>Title</Label>
                <Input value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} placeholder="Seasonal Offer" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Type</Label>
                <Select value={form.discountType} onValueChange={(v) => setForm((p) => ({ ...p, discountType: v as "PERCENT" | "FLAT" }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PERCENT">Percent (%)</SelectItem>
                    <SelectItem value="FLAT">Flat (₹)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Value</Label>
                <Input type="number" value={form.discountValue} onChange={(e) => setForm((p) => ({ ...p, discountValue: Number(e.target.value) }))} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label>Min Order ₹</Label>
                <Input type="number" value={form.minOrderInr} onChange={(e) => setForm((p) => ({ ...p, minOrderInr: Number(e.target.value) }))} />
              </div>
              <div className="space-y-1">
                <Label>Max Disc ₹</Label>
                <Input value={form.maxDiscountInr} onChange={(e) => setForm((p) => ({ ...p, maxDiscountInr: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Limit</Label>
                <Input value={form.usageLimit} onChange={(e) => setForm((p) => ({ ...p, usageLimit: e.target.value }))} />
              </div>
            </div>
          </div>
          <DialogFooter><Button onClick={saveCoupon}>Save Coupon</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
