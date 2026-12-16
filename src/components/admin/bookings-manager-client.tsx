"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { SegmentFilterPills } from "@/components/admin/segment-filter-pills";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateInZone, formatPrice, formatTimeInZone } from "@/lib/format";
import type { GenderSegmentType, SalonBusinessTypeValue } from "@/lib/gender";

export interface AdminBookingRow {
  id: string;
  bookingCode: string;
  segment: GenderSegmentType;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  status: string;
  paymentMode: string;
  startAt: string;
  timezone: string;
  totalPaise: number;
  amountPaidPaise: number;
  amountDuePaise: number;
  staff: { id: string; name: string; segment: GenderSegmentType };
  services: Array<{ serviceId: string; serviceName: string }>;
}

export function BookingsManagerClient({
  initialBookings,
  staffList,
  businessType = "UNISEX",
}: {
  initialBookings: AdminBookingRow[];
  staffList: Array<{ id: string; name: string; segment: GenderSegmentType }>;
  businessType?: SalonBusinessTypeValue;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [segmentFilter, setSegmentFilter] = useState<"ALL" | GenderSegmentType>("ALL");
  const [selected, setSelected] = useState<AdminBookingRow | null>(null);
  const [newStatus, setNewStatus] = useState("");
  const [newStaffId, setNewStaffId] = useState("");
  const [rescheduleDateTime, setRescheduleDateTime] = useState("");
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return initialBookings.filter((b) => {
      if (statusFilter !== "ALL" && b.status !== statusFilter) return false;
      if (segmentFilter !== "ALL" && b.segment !== segmentFilter) return false;
      if (!q) return true;
      return `${b.bookingCode} ${b.customerName} ${b.customerPhone} ${b.staff.name}`
        .toLowerCase()
        .includes(q);
    });
  }, [initialBookings, query, statusFilter, segmentFilter]);

  async function patchAppointment(id: string, payload: Record<string, unknown>, message: string) {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/appointments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Update failed");
        return;
      }
      toast.success(message);
      setSelected(null);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search booking code, guest name, phone..."
            className="bg-card pl-9"
          />
        </div>
        <SegmentFilterPills
          value={segmentFilter}
          onChange={setSegmentFilter}
          businessType={businessType}
        />
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-44 bg-card">
            <SelectValue placeholder="Filter status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Statuses</SelectItem>
            <SelectItem value="CONFIRMED">Confirmed</SelectItem>
            <SelectItem value="CHECKED_IN">Checked In</SelectItem>
            <SelectItem value="COMPLETED">Completed</SelectItem>
            <SelectItem value="PENDING_PAYMENT">Pending Payment</SelectItem>
            <SelectItem value="CANCELLED">Cancelled</SelectItem>
            <SelectItem value="NO_SHOW">No Show</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="app-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Guest</TableHead>
              <TableHead>Service &amp; Staff</TableHead>
              <TableHead>Slot</TableHead>
              <TableHead>Payment</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="font-mono text-xs font-medium">
                  <div className="flex flex-col items-start gap-1">
                    <span>{b.bookingCode}</span>
                    <Badge variant="outline" className="rounded-full text-[9px]">
                      {b.segment}
                    </Badge>
                  </div>
                </TableCell>
                <TableCell>
                  <p className="text-xs font-semibold">{b.customerName}</p>
                  <p className="text-[11px] text-muted-foreground">{b.customerPhone}</p>
                </TableCell>
                <TableCell>
                  <p className="max-w-52 truncate text-xs font-medium">
                    {b.services.map((s) => s.serviceName).join(", ")}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{b.staff.name}</p>
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {formatDateInZone(b.startAt, b.timezone)}
                  <br />
                  {formatTimeInZone(b.startAt, b.timezone)}
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {formatPrice(b.totalPaise)}
                  <p className="text-[10px] text-muted-foreground">
                    {b.amountDuePaise > 0 ? `Due ${formatPrice(b.amountDuePaise)}` : "Settled"}
                  </p>
                </TableCell>
                <TableCell>
                  <Badge variant="secondary" className="rounded-full text-[10px]">
                    {b.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-full text-xs"
                    onClick={() => {
                      setSelected(b);
                      setNewStatus(b.status);
                      setNewStaffId(b.staff.id);
                      setRescheduleDateTime("");
                    }}
                  >
                    Manage
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Manage {selected?.bookingCode}</DialogTitle>
          </DialogHeader>
          {selected ? (
            <div className="space-y-4 text-sm">
              <div className="rounded-xl bg-muted/50 p-3 text-xs">
                <p className="font-semibold">{selected.customerName}</p>
                <p className="text-muted-foreground">
                  {selected.customerPhone} • {selected.services.map((s) => s.serviceName).join(", ")}
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <Select value={newStatus} onValueChange={setNewStatus}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="CONFIRMED">Confirmed</SelectItem>
                      <SelectItem value="CHECKED_IN">Checked In</SelectItem>
                      <SelectItem value="COMPLETED">Completed</SelectItem>
                      <SelectItem value="NO_SHOW">No Show</SelectItem>
                      <SelectItem value="CANCELLED">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Assigned Specialist</Label>
                  <Select value={newStaffId} onValueChange={setNewStaffId}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {staffList
                        .filter((s) => s.segment === selected.segment)
                        .map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="adm-resch">Reschedule Date &amp; Time (optional)</Label>
                <Input
                  id="adm-resch"
                  type="datetime-local"
                  value={rescheduleDateTime}
                  onChange={(e) => setRescheduleDateTime(e.target.value)}
                />
              </div>

              {selected.amountDuePaise > 0 ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full rounded-full text-xs"
                  disabled={saving}
                  onClick={() =>
                    patchAppointment(
                      selected.id,
                      { markPaidAtSalon: true, paidMethod: "SALON_UPI" },
                      "Payment recorded as settled at salon",
                    )
                  }
                >
                  Collect Balance ({formatPrice(selected.amountDuePaise)}) at Salon
                </Button>
              ) : null}
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelected(null)}>
              Close
            </Button>
            <Button
              disabled={saving}
              onClick={() => {
                if (!selected) return;
                patchAppointment(
                  selected.id,
                  {
                    status: newStatus,
                    staffId: newStaffId,
                    ...(rescheduleDateTime
                      ? { startAtIso: new Date(rescheduleDateTime).toISOString() }
                      : {}),
                  },
                  "Appointment updated",
                );
              }}
            >
              {saving ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
