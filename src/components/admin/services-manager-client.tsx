"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ImagePickerField } from "@/components/admin/image-picker-field";
import { SegmentFilterPills } from "@/components/admin/segment-filter-pills";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { formatDuration, formatPrice } from "@/lib/format";
import type { GenderSegmentType, SalonBusinessTypeValue } from "@/lib/gender";

interface CatRow {
  id: string;
  segment: GenderSegmentType;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
}

interface SvcRow {
  id: string;
  segment: GenderSegmentType;
  categoryId: string;
  name: string;
  slug: string;
  shortDesc: string | null;
  description: string;
  durationMin: number;
  bufferAfterMin: number;
  pricePaise: number;
  discountPricePaise: number | null;
  imageUrl: string | null;
  isFeatured: boolean;
  isPopular: boolean;
  isActive: boolean;
  category: { name: string };
}

export function ServicesManagerClient({
  services,
  categories,
  businessType = "UNISEX",
}: {
  services: SvcRow[];
  categories: CatRow[];
  businessType?: SalonBusinessTypeValue;
}) {
  const router = useRouter();
  const defaultSegment: GenderSegmentType =
    businessType === "MEN_ONLY" ? "MEN" : "WOMEN";
  const [segmentFilter, setSegmentFilter] = useState<"ALL" | GenderSegmentType>("ALL");
  const [svcOpen, setSvcOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const [svcForm, setSvcForm] = useState({
    id: "",
    segment: defaultSegment,
    categoryId:
      categories.find((c) => c.segment === defaultSegment)?.id ??
      categories[0]?.id ??
      "",
    name: "",
    slug: "",
    shortDesc: "",
    description: "",
    durationMin: 60,
    bufferAfterMin: 10,
    priceInr: 1500,
    discountPriceInr: "",
    imageUrl: "/images/salon/service-hair.png",
    isFeatured: false,
    isPopular: false,
    isActive: true,
  });

  const [catForm, setCatForm] = useState({
    id: "",
    segment: defaultSegment,
    name: "",
    slug: "",
    description: "",
    imageUrl: "/images/salon/service-hair.png",
    sortOrder: 0,
    isActive: true,
  });

  const visibleServices = useMemo(
    () =>
      segmentFilter === "ALL"
        ? services
        : services.filter((s) => s.segment === segmentFilter),
    [services, segmentFilter],
  );

  const visibleCategories = useMemo(
    () =>
      segmentFilter === "ALL"
        ? categories
        : categories.filter((c) => c.segment === segmentFilter),
    [categories, segmentFilter],
  );

  const matchingCategories = useMemo(
    () => categories.filter((c) => c.segment === svcForm.segment),
    [categories, svcForm.segment],
  );

  function openEditService(s: SvcRow) {
    setSvcForm({
      id: s.id,
      segment: s.segment,
      categoryId: s.categoryId,
      name: s.name,
      slug: s.slug,
      shortDesc: s.shortDesc ?? "",
      description: s.description,
      durationMin: s.durationMin,
      bufferAfterMin: s.bufferAfterMin,
      priceInr: Math.round(s.pricePaise / 100),
      discountPriceInr: s.discountPricePaise ? String(Math.round(s.discountPricePaise / 100)) : "",
      imageUrl: s.imageUrl ?? "/images/salon/service-hair.png",
      isFeatured: s.isFeatured,
      isPopular: s.isPopular,
      isActive: s.isActive,
    });
    setSvcOpen(true);
  }

  async function saveService() {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...svcForm,
          id: svcForm.id || undefined,
          discountPriceInr: svcForm.discountPriceInr ? Number(svcForm.discountPriceInr) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const detail = data.error?.details?.[0];
        toast.error(
          detail ? `${detail.field}: ${detail.message}` : data.error?.message || "Failed to save service",
        );
        return;
      }
      toast.success("Service saved");
      setSvcOpen(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function archiveService(id: string) {
    const res = await fetch("/api/admin/services", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      toast.success("Service disabled");
      router.refresh();
    }
  }

  async function saveCategory() {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...catForm,
          id: catForm.id || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const detail = data.error?.details?.[0];
        toast.error(
          detail ? `${detail.field}: ${detail.message}` : data.error?.message || "Failed to save category",
        );
        return;
      }
      toast.success("Category saved");
      setCatOpen(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Tabs defaultValue="services" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <TabsList>
            <TabsTrigger value="services">Services ({visibleServices.length})</TabsTrigger>
            <TabsTrigger value="categories">Categories ({visibleCategories.length})</TabsTrigger>
          </TabsList>
          <SegmentFilterPills
            value={segmentFilter}
            onChange={setSegmentFilter}
            businessType={businessType}
          />
        </div>

        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => {
              const targetSeg: GenderSegmentType =
                segmentFilter === "ALL" ? defaultSegment : segmentFilter;
              setCatForm({
                id: "",
                segment: targetSeg,
                name: "",
                slug: "",
                description: "",
                imageUrl:
                  targetSeg === "MEN"
                    ? "/images/salon/service-men-grooming.png"
                    : "/images/salon/service-hair.png",
                sortOrder: categories.length + 1,
                isActive: true,
              });
              setCatOpen(true);
            }}
          >
            <Plus className="mr-1 size-3.5" /> Add Category
          </Button>
          <Button
            size="sm"
            className="rounded-full"
            onClick={() => {
              const targetSeg: GenderSegmentType =
                segmentFilter === "ALL" ? defaultSegment : segmentFilter;
              setSvcForm({
                id: "",
                segment: targetSeg,
                categoryId:
                  categories.find((c) => c.segment === targetSeg)?.id ??
                  categories[0]?.id ??
                  "",
                name: "",
                slug: "",
                shortDesc: "",
                description: "",
                durationMin: 60,
                bufferAfterMin: 10,
                priceInr: 1500,
                discountPriceInr: "",
                imageUrl:
                  targetSeg === "MEN"
                    ? "/images/salon/service-men-grooming.png"
                    : "/images/salon/service-hair.png",
                isFeatured: false,
                isPopular: false,
                isActive: true,
              });
              setSvcOpen(true);
            }}
          >
            <Plus className="mr-1 size-3.5" /> Add Service
          </Button>
        </div>
      </div>

      <TabsContent value="services" className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {visibleServices.map((s) => (
          <div key={s.id} className="app-card flex flex-col justify-between p-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Badge variant="outline" className="rounded-full text-[10px]">
                    {s.segment}
                  </Badge>
                  <Badge variant="secondary" className="rounded-full text-[10px]">
                    {s.category.name}
                  </Badge>
                </div>
                <Badge variant={s.isActive ? "default" : "outline"} className="rounded-full text-[10px]">
                  {s.isActive ? "Active" : "Disabled"}
                </Badge>
              </div>
              <h3 className="text-sm font-semibold">{s.name}</h3>
              <p className="font-mono text-xs text-muted-foreground">
                {formatPrice(s.discountPricePaise ?? s.pricePaise)} • {formatDuration(s.durationMin)}
              </p>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3">
              <Button variant="outline" size="sm" className="rounded-full text-xs" onClick={() => openEditService(s)}>
                Edit
              </Button>
              <Button variant="ghost" size="icon" onClick={() => archiveService(s.id)} aria-label="Disable">
                <Trash2 className="size-4 text-muted-foreground" />
              </Button>
            </div>
          </div>
        ))}
      </TabsContent>

      <TabsContent value="categories" className="grid gap-3.5 sm:grid-cols-2">
        {visibleCategories.map((c) => (
          <div key={c.id} className="app-card flex items-center justify-between p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold">{c.name}</h3>
                <Badge variant="outline" className="rounded-full text-[10px]">
                  {c.segment}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">{c.description}</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="rounded-full text-xs"
              onClick={() => {
                setCatForm({
                  id: c.id,
                  segment: c.segment,
                  name: c.name,
                  slug: c.slug,
                  description: c.description ?? "",
                  imageUrl: c.imageUrl ?? "",
                  sortOrder: c.sortOrder,
                  isActive: c.isActive,
                });
                setCatOpen(true);
              }}
            >
              Edit
            </Button>
          </div>
        ))}
      </TabsContent>

      <Dialog open={svcOpen} onOpenChange={setSvcOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>{svcForm.id ? "Edit Service" : "New Service"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Name</Label>
                <Input
                  value={svcForm.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setSvcForm((p) => ({
                      ...p,
                      name,
                      slug: p.id ? p.slug : name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
                    }));
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label>Slug</Label>
                <Input
                  value={svcForm.slug}
                  onChange={(e) => setSvcForm((p) => ({ ...p, slug: e.target.value }))}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Gender Experience</Label>
                <Select
                  value={svcForm.segment}
                  onValueChange={(v) => {
                    const seg = v as GenderSegmentType;
                    const firstCat = categories.find((c) => c.segment === seg);
                    setSvcForm((p) => ({
                      ...p,
                      segment: seg,
                      categoryId: firstCat?.id ?? "",
                    }));
                  }}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MEN">MEN</SelectItem>
                    <SelectItem value="WOMEN">WOMEN</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Category</Label>
                <Select
                  value={svcForm.categoryId}
                  onValueChange={(v) => setSvcForm((p) => ({ ...p, categoryId: v }))}
                >
                  <SelectTrigger><SelectValue placeholder="Create matching category first" /></SelectTrigger>
                  <SelectContent>
                    {matchingCategories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label>Price (₹)</Label>
                <Input
                  type="number"
                  value={svcForm.priceInr}
                  onChange={(e) => setSvcForm((p) => ({ ...p, priceInr: Number(e.target.value) }))}
                />
              </div>
              <div className="space-y-1">
                <Label>Offer (₹)</Label>
                <Input
                  type="number"
                  value={svcForm.discountPriceInr}
                  onChange={(e) => setSvcForm((p) => ({ ...p, discountPriceInr: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label>Duration (m)</Label>
                <Input
                  type="number"
                  value={svcForm.durationMin}
                  onChange={(e) => setSvcForm((p) => ({ ...p, durationMin: Number(e.target.value) }))}
                />
              </div>
              <div className="space-y-1">
                <Label>Buffer (m)</Label>
                <Input
                  type="number"
                  value={svcForm.bufferAfterMin}
                  onChange={(e) => setSvcForm((p) => ({ ...p, bufferAfterMin: Number(e.target.value) }))}
                />
              </div>
            </div>
            <ImagePickerField
              label="Service Image"
              value={svcForm.imageUrl}
              onChange={(url) => setSvcForm((p) => ({ ...p, imageUrl: url }))}
              folder="services"
            />
            <div className="space-y-1">
              <Label>Short Summary</Label>
              <Input
                value={svcForm.shortDesc}
                onChange={(e) => setSvcForm((p) => ({ ...p, shortDesc: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Description</Label>
              <Textarea
                rows={3}
                value={svcForm.description}
                onChange={(e) => setSvcForm((p) => ({ ...p, description: e.target.value }))}
              />
            </div>
            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex items-center gap-2 text-xs">
                <Checkbox
                  checked={svcForm.isFeatured}
                  onCheckedChange={(v) => setSvcForm((p) => ({ ...p, isFeatured: Boolean(v) }))}
                />
                Featured
              </label>
              <label className="flex items-center gap-2 text-xs">
                <Checkbox
                  checked={svcForm.isPopular}
                  onCheckedChange={(v) => setSvcForm((p) => ({ ...p, isPopular: Boolean(v) }))}
                />
                Popular
              </label>
              <label className="flex items-center gap-2 text-xs">
                <Checkbox
                  checked={svcForm.isActive}
                  onCheckedChange={(v) => setSvcForm((p) => ({ ...p, isActive: Boolean(v) }))}
                />
                Active
              </label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSvcOpen(false)}>Cancel</Button>
            <Button onClick={saveService} disabled={busy}>{busy ? "Saving..." : "Save Service"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={catOpen} onOpenChange={setCatOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>{catForm.id ? "Edit Category" : "New Category"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="space-y-1">
              <Label>Gender Experience</Label>
              <Select
                value={catForm.segment}
                onValueChange={(v) => setCatForm((p) => ({ ...p, segment: v as GenderSegmentType }))}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="MEN">MEN</SelectItem>
                  <SelectItem value="WOMEN">WOMEN</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Name</Label>
              <Input
                value={catForm.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setCatForm((p) => ({
                    ...p,
                    name,
                    slug: p.id ? p.slug : name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
                  }));
                }}
              />
            </div>
            <div className="space-y-1">
              <Label>Slug</Label>
              <Input value={catForm.slug} onChange={(e) => setCatForm((p) => ({ ...p, slug: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Description</Label>
              <Textarea rows={2} value={catForm.description} onChange={(e) => setCatForm((p) => ({ ...p, description: e.target.value }))} />
            </div>
            <ImagePickerField
              label="Category Image"
              value={catForm.imageUrl}
              onChange={(url) => setCatForm((p) => ({ ...p, imageUrl: url }))}
              folder="categories"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCatOpen(false)}>Cancel</Button>
            <Button onClick={saveCategory} disabled={busy}>Save Category</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Tabs>
  );
}
