"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { SegmentFilterPills } from "@/components/admin/segment-filter-pills";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatPrice, formatTimeInZone } from "@/lib/format";
import type { GenderSegmentType, SalonBusinessTypeValue } from "@/lib/gender";

export interface CalendarAppointment {
  id: string;
  bookingCode: string;
  segment: GenderSegmentType;
  customerName: string;
  status: string;
  startAt: string;
  endAt: string;
  timezone: string;
  totalPaise: number;
  staff: { id: string; name: string; segment: GenderSegmentType };
  services: Array<{ serviceName: string }>;
}

function dateKey(d: Date, tz = "Asia/Kolkata") {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function CalendarViewClient({
  appointments,
  staffList,
  businessType = "UNISEX",
}: {
  appointments: CalendarAppointment[];
  staffList: Array<{ id: string; name: string; segment: GenderSegmentType }>;
  businessType?: SalonBusinessTypeValue;
}) {
  const [view, setView] = useState<"daily" | "weekly" | "monthly">("weekly");
  const [staffFilter, setStaffFilter] = useState("all");
  const [segmentFilter, setSegmentFilter] = useState<"ALL" | GenderSegmentType>("ALL");
  const [anchorDate, setAnchorDate] = useState(() => new Date());

  const filtered = useMemo(
    () =>
      appointments.filter((a) => {
        if (segmentFilter !== "ALL" && a.segment !== segmentFilter) return false;
        return staffFilter === "all" ? true : a.staff.id === staffFilter;
      }),
    [appointments, staffFilter, segmentFilter],
  );

  const visibleDays = useMemo(() => {
    const start = new Date(anchorDate);
    if (view === "daily") return [start];
    if (view === "weekly") {
      const day = start.getDay();
      start.setDate(start.getDate() - day);
      return Array.from({ length: 7 }).map((_, i) => {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        return d;
      });
    }
    const first = new Date(start.getFullYear(), start.getMonth(), 1);
    const total = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
    return Array.from({ length: total }).map((_, i) => {
      const d = new Date(first);
      d.setDate(i + 1);
      return d;
    });
  }, [anchorDate, view]);

  const shift = (dir: -1 | 1) => {
    const d = new Date(anchorDate);
    if (view === "daily") d.setDate(d.getDate() + dir);
    else if (view === "weekly") d.setDate(d.getDate() + dir * 7);
    else d.setMonth(d.getMonth() + dir);
    setAnchorDate(d);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => shift(-1)} aria-label="Previous">
            <ChevronLeft className="size-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setAnchorDate(new Date())}>
            Today
          </Button>
          <Button variant="outline" size="icon" onClick={() => shift(1)} aria-label="Next">
            <ChevronRight className="size-4" />
          </Button>
          <span className="ml-2 text-sm font-semibold">
            {anchorDate.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentFilterPills
            value={segmentFilter}
            onChange={(next) => {
              setSegmentFilter(next);
              setStaffFilter("all");
            }}
            businessType={businessType}
          />
          <Select value={staffFilter} onValueChange={setStaffFilter}>
            <SelectTrigger className="w-44 bg-card text-xs">
              <SelectValue placeholder="All Specialists" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Specialists</SelectItem>
              {staffList
                .filter((s) => segmentFilter === "ALL" || s.segment === segmentFilter)
                .map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>

          <Tabs value={view} onValueChange={(v) => setView(v as typeof view)}>
            <TabsList>
              <TabsTrigger value="daily" className="text-xs">Day</TabsTrigger>
              <TabsTrigger value="weekly" className="text-xs">Week</TabsTrigger>
              <TabsTrigger value="monthly" className="text-xs">Month</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      <div
        className={
          view === "daily"
            ? "grid gap-3"
            : view === "weekly"
              ? "grid gap-3 md:grid-cols-7"
              : "grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7"
        }
      >
        {visibleDays.map((day) => {
          const key = dateKey(day);
          const dayItems = filtered.filter((a) => dateKey(new Date(a.startAt), a.timezone) === key);
          return (
            <div key={key} className="app-card min-h-32 space-y-2 p-3">
              <div className="flex items-center justify-between border-b border-border/60 pb-1.5 text-xs">
                <span className="font-semibold">
                  {day.toLocaleDateString("en-US", { weekday: "short", day: "numeric" })}
                </span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {dayItems.length}
                </span>
              </div>
              <div className="space-y-1.5">
                {dayItems.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground/70">No bookings</p>
                ) : (
                  dayItems.map((appt) => (
                    <div
                      key={appt.id}
                      className="rounded-lg border border-border/70 bg-muted/40 p-2 text-[11px]"
                    >
                      <div className="flex items-center justify-between font-mono font-semibold">
                        <span>{formatTimeInZone(appt.startAt, appt.timezone)}</span>
                        <div className="flex items-center gap-1">
                          <Badge variant="outline" className="h-4 px-1 text-[8px]">
                            {appt.segment}
                          </Badge>
                          <Badge variant="secondary" className="h-4 px-1.5 text-[9px]">
                            {appt.status}
                          </Badge>
                        </div>
                      </div>
                      <p className="mt-0.5 truncate font-medium">{appt.customerName}</p>
                      <p className="truncate text-muted-foreground">
                        {appt.staff.name} • {formatPrice(appt.totalPaise)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
