"use client";

import { Calendar, Plus, Trash2 } from "lucide-react";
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
import { Switch } from "@/components/ui/switch";
import { formatDateInZone, formatTimeInZone } from "@/lib/format";
import type { GenderSegmentType, SalonBusinessTypeValue } from "@/lib/gender";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface StaffRow {
  id: string;
  segment: GenderSegmentType;
  name: string;
  slug: string;
  title: string;
  specialty: string | null;
  bio: string | null;
  avatarUrl: string | null;
  experienceYears: number;
  isActive: boolean;
  services: Array<{ serviceId: string; service: { name: string } }>;
  schedules: Array<{ dayOfWeek: number; startTime: string; endTime: string; isWorking: boolean }>;
  breaks: Array<{ id: string; label: string; startTime: string; endTime: string }>;
  leaves: Array<{ id: string; startDate: string; endDate: string; reason: string | null }>;
  appointments: Array<{ id: string; bookingCode: string; customerName: string; startAt: string; status: string }>;
}

export function StaffManagerClient({
  staffList,
  allServices,
  canManage = true,
  businessType = "UNISEX",
}: {
  staffList: StaffRow[];
  allServices: Array<{ id: string; name: string; segment: GenderSegmentType }>;
  canManage?: boolean;
  businessType?: SalonBusinessTypeValue;
}) {
  const router = useRouter();
  const defaultSegment: GenderSegmentType =
    businessType === "MEN_ONLY" ? "MEN" : "WOMEN";
  const [segmentFilter, setSegmentFilter] = useState<"ALL" | GenderSegmentType>("ALL");
  const [open, setOpen] = useState(false);
  const [breakOpen, setBreakOpen] = useState<string | null>(null);
  const [leaveOpen, setLeaveOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    id: "",
    segment: defaultSegment,
    name: "",
    slug: "",
    title: "",
    specialty: "",
    avatarUrl: "/images/salon/service-hair.png",
    experienceYears: 5,
    isActive: true,
    serviceIds: [] as string[],
    schedules: DAYS.map((_, idx) => ({
      dayOfWeek: idx,
      startTime: "09:30",
      endTime: "19:30",
      isWorking: idx !== 1,
    })),
  });

  const [breakForm, setBreakForm] = useState({ label: "Lunch Break", startTime: "13:30", endTime: "14:15" });
  const [leaveForm, setLeaveForm] = useState({ startDate: "", endDate: "", reason: "" });

  const visibleStaff = useMemo(
    () =>
      segmentFilter === "ALL"
        ? staffList
        : staffList.filter((m) => m.segment === segmentFilter),
    [staffList, segmentFilter],
  );

  const assignableServices = useMemo(
    () => allServices.filter((svc) => svc.segment === form.segment),
    [allServices, form.segment],
  );

  function editMember(m: StaffRow) {
    setForm({
      id: m.id,
      segment: m.segment,
      name: m.name,
      slug: m.slug,
      title: m.title,
      specialty: m.specialty ?? "",
      avatarUrl: m.avatarUrl ?? "/images/salon/service-hair.png",
      experienceYears: m.experienceYears,
      isActive: m.isActive,
      serviceIds: m.services.map((s) => s.serviceId),
      schedules: DAYS.map((_, idx) => {
        const found = m.schedules.find((sch) => sch.dayOfWeek === idx);
        return found ?? { dayOfWeek: idx, startTime: "09:30", endTime: "19:30", isWorking: true };
      }),
    });
    setOpen(true);
  }

  async function saveStaff() {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, id: form.id || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Failed to save staff");
        return;
      }
      toast.success("Specialist saved");
      setOpen(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function addBreak() {
    if (!breakOpen) return;
    const res = await fetch("/api/admin/staff/breaks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ staffId: breakOpen, ...breakForm }),
    });
    if (res.ok) {
      toast.success("Break added");
      setBreakOpen(null);
      router.refresh();
    }
  }

  async function removeBreak(id: string) {
    await fetch("/api/admin/staff/breaks", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    toast.success("Break removed");
    router.refresh();
  }

  async function addLeave() {
    if (!leaveOpen || !leaveForm.startDate || !leaveForm.endDate) return;
    const res = await fetch("/api/admin/staff/leaves", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        staffId: leaveOpen,
        startDate: new Date(`${leaveForm.startDate}T00:00:00+05:30`).toISOString(),
        endDate: new Date(`${leaveForm.endDate}T23:59:59+05:30`).toISOString(),
        reason: leaveForm.reason,
        isFullDay: true,
      }),
    });
    if (res.ok) {
      toast.success("Leave scheduled");
      setLeaveOpen(null);
      router.refresh();
    }
  }

  async function removeLeave(id: string) {
    await fetch("/api/admin/staff/leaves", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    toast.success("Leave removed");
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
        {canManage ? (
          <Button
            size="sm"
            className="rounded-full"
            onClick={() => {
              const targetSeg: GenderSegmentType =
                segmentFilter === "ALL" ? defaultSegment : segmentFilter;
              setForm({
                id: "",
                segment: targetSeg,
                name: "",
                slug: "",
                title: "",
                specialty: "",
                avatarUrl:
                  targetSeg === "MEN"
                    ? "/images/salon/gender-men.png"
                    : "/images/salon/service-hair.png",
                experienceYears: 4,
                isActive: true,
                serviceIds: [],
                schedules: DAYS.map((_, idx) => ({
                  dayOfWeek: idx,
                  startTime: "09:30",
                  endTime: "19:30",
                  isWorking: true,
                })),
              });
              setOpen(true);
            }}
          >
            <Plus className="mr-1 size-3.5" /> Add Specialist
          </Button>
        ) : (
          <div className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
            Read-only schedule view for your role. Contact a Salon Manager or Super Admin to edit shifts.
          </div>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {visibleStaff.map((m) => (
          <div key={m.id} className="app-card space-y-4 p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold">{m.name}</h2>
                  <Badge variant="outline" className="rounded-full text-[10px]">
                    {m.segment}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">{m.title}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={m.isActive ? "default" : "secondary"} className="rounded-full text-[10px]">
                  {m.isActive ? "Active" : "Inactive"}
                </Badge>
                {canManage ? (
                  <Button variant="outline" size="sm" className="rounded-full text-xs" onClick={() => editMember(m)}>
                    Edit Schedule &amp; Profile
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {m.services.map((s) => (
                <Badge key={s.serviceId} variant="secondary" className="rounded-full text-[10px]">
                  {s.service.name}
                </Badge>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {m.schedules.map((sch) => (
                <span
                  key={sch.dayOfWeek}
                  className={`rounded-md px-2 py-0.5 font-mono ${
                    sch.isWorking ? "bg-muted text-foreground" : "bg-muted/40 text-muted-foreground line-through"
                  }`}
                >
                  {DAYS[sch.dayOfWeek]} {sch.isWorking ? `${sch.startTime}–${sch.endTime}` : "Off"}
                </span>
              ))}
            </div>

            <div className="grid gap-3 border-t border-border/60 pt-3 text-xs sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Daily Breaks</span>
                  {canManage ? (
                    <button type="button" className="underline" onClick={() => setBreakOpen(m.id)}>
                      + Add
                    </button>
                  ) : null}
                </div>
                {m.breaks.map((b) => (
                  <div key={b.id} className="flex items-center justify-between rounded-lg bg-muted/60 px-2.5 py-1">
                    <span>{b.label} ({b.startTime}–{b.endTime})</span>
                    {canManage ? (
                      <button type="button" onClick={() => removeBreak(b.id)} aria-label="Delete break">
                        <Trash2 className="size-3.5 text-muted-foreground" />
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Leaves &amp; Holidays</span>
                  {canManage ? (
                    <button type="button" className="underline" onClick={() => setLeaveOpen(m.id)}>
                      + Add
                    </button>
                  ) : null}
                </div>
                {m.leaves.length === 0 ? (
                  <p className="text-muted-foreground">No upcoming time off</p>
                ) : (
                  m.leaves.map((l) => (
                    <div key={l.id} className="flex items-center justify-between rounded-lg bg-muted/60 px-2.5 py-1">
                      <span>{formatDateInZone(l.startDate)}</span>
                      {canManage ? (
                        <button type="button" onClick={() => removeLeave(l.id)} aria-label="Delete leave">
                          <Trash2 className="size-3.5 text-muted-foreground" />
                        </button>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="border-t border-border/60 pt-3 text-xs">
              <p className="mb-1.5 flex items-center gap-1.5 font-semibold">
                <Calendar className="size-3.5" /> Upcoming Slots ({m.appointments.length})
              </p>
              <div className="space-y-1">
                {m.appointments.slice(0, 3).map((a) => (
                  <div key={a.id} className="flex justify-between text-muted-foreground">
                    <span>{a.customerName} ({a.bookingCode})</span>
                    <span className="font-mono">{formatDateInZone(a.startAt)} {formatTimeInZone(a.startAt)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>{form.id ? "Edit Specialist" : "Add Specialist"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <div className="space-y-1">
              <Label>Gender Experience</Label>
              <Select
                value={form.segment}
                onValueChange={(v) => {
                  const nextSeg = v as GenderSegmentType;
                  setForm((p) => ({
                    ...p,
                    segment: nextSeg,
                    serviceIds: p.serviceIds.filter((id) =>
                      allServices.some((s) => s.id === id && s.segment === nextSeg),
                    ),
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
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Name</Label>
                <Input
                  value={form.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setForm((p) => ({
                      ...p,
                      name,
                      slug: p.id ? p.slug : name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
                    }));
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label>Title</Label>
                <Input value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} />
              </div>
            </div>

            <ImagePickerField
              label="Specialist Photo"
              value={form.avatarUrl}
              onChange={(url) => setForm((p) => ({ ...p, avatarUrl: url }))}
              folder="staff"
            />

            <div className="space-y-1.5">
              <Label>Assigned {form.segment} Services</Label>
              <div className="grid grid-cols-1 gap-2 rounded-xl border border-border p-3 sm:grid-cols-2">
                {assignableServices.map((svc) => (
                  <label key={svc.id} className="flex items-center gap-2 text-xs">
                    <Checkbox
                      checked={form.serviceIds.includes(svc.id)}
                      onCheckedChange={(checked) =>
                        setForm((p) => ({
                          ...p,
                          serviceIds: checked
                            ? [...p.serviceIds, svc.id]
                            : p.serviceIds.filter((x) => x !== svc.id),
                        }))
                      }
                    />
                    {svc.name}
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Weekly Working Hours</Label>
              {form.schedules.map((sch, idx) => (
                <div key={sch.dayOfWeek} className="flex items-center gap-2 text-xs">
                  <span className="w-10 font-medium">{DAYS[sch.dayOfWeek]}</span>
                  <Switch
                    checked={sch.isWorking}
                    onCheckedChange={(v) =>
                      setForm((p) => ({
                        ...p,
                        schedules: p.schedules.map((item, i) =>
                          i === idx ? { ...item, isWorking: v } : item,
                        ),
                      }))
                    }
                  />
                  <Input
                    type="time"
                    value={sch.startTime}
                    disabled={!sch.isWorking}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        schedules: p.schedules.map((item, i) =>
                          i === idx ? { ...item, startTime: e.target.value } : item,
                        ),
                      }))
                    }
                    className="h-8 w-28"
                  />
                  <Input
                    type="time"
                    value={sch.endTime}
                    disabled={!sch.isWorking}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        schedules: p.schedules.map((item, i) =>
                          i === idx ? { ...item, endTime: e.target.value } : item,
                        ),
                      }))
                    }
                    className="h-8 w-28"
                  />
                </div>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={saveStaff} disabled={busy}>{busy ? "Saving..." : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(breakOpen)} onOpenChange={(o) => !o && setBreakOpen(null)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle>Add Break</DialogTitle></DialogHeader>
          <div className="space-y-3 text-sm">
            <Input value={breakForm.label} onChange={(e) => setBreakForm((p) => ({ ...p, label: e.target.value }))} />
            <div className="grid grid-cols-2 gap-2">
              <Input type="time" value={breakForm.startTime} onChange={(e) => setBreakForm((p) => ({ ...p, startTime: e.target.value }))} />
              <Input type="time" value={breakForm.endTime} onChange={(e) => setBreakForm((p) => ({ ...p, endTime: e.target.value }))} />
            </div>
          </div>
          <DialogFooter><Button onClick={addBreak}>Save Break</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(leaveOpen)} onOpenChange={(o) => !o && setLeaveOpen(null)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle>Schedule Leave / Holiday</DialogTitle></DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <Input type="date" value={leaveForm.startDate} onChange={(e) => setLeaveForm((p) => ({ ...p, startDate: e.target.value }))} />
              <Input type="date" value={leaveForm.endDate} onChange={(e) => setLeaveForm((p) => ({ ...p, endDate: e.target.value }))} />
            </div>
            <Input placeholder="Reason (optional)" value={leaveForm.reason} onChange={(e) => setLeaveForm((p) => ({ ...p, reason: e.target.value }))} />
          </div>
          <DialogFooter><Button onClick={addLeave}>Save Leave</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
