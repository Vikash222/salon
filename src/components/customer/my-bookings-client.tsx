"use client";

import { CalendarClock, CalendarX2, Clock, MessageSquarePlus, Star } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { formatDateInZone, formatPrice, formatTimeInZone } from "@/lib/format";

export interface BookingCardItem {
  id: string;
  bookingCode: string;
  status: string;
  paymentMode: string;
  startAt: string;
  endAt: string;
  timezone: string;
  totalPaise: number;
  amountPaidPaise: number;
  amountDuePaise: number;
  staff: { id: string; name: string; title: string };
  services: Array<{ serviceId: string; serviceName: string; durationMin: number }>;
  payments: Array<{ receiptNumber: string; status: string }>;
  review: { id: string; rating: number } | null;
}

export function MyBookingsClient({ appointments }: { appointments: BookingCardItem[] }) {
  const router = useRouter();
  const [cancelTarget, setCancelTarget] = useState<BookingCardItem | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [rescheduleTarget, setRescheduleTarget] = useState<BookingCardItem | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [slots, setSlots] = useState<Array<{ startAtIso: string; label: string }>>([]);
  const [selectedSlotIso, setSelectedSlotIso] = useState("");
  const [loadingSlots, setLoadingSlots] = useState(false);

  const [reviewTarget, setReviewTarget] = useState<BookingCardItem | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  const upcoming = appointments.filter((a) =>
    ["CONFIRMED", "CHECKED_IN", "PENDING_PAYMENT"].includes(a.status),
  );
  const history = appointments.filter((a) => !upcoming.includes(a));

  async function confirmCancel() {
    if (!cancelTarget) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/bookings/${cancelTarget.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: cancelReason }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Cannot cancel appointment");
        return;
      }
      toast.success("Appointment cancelled");
      setCancelTarget(null);
      setCancelReason("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function loadRescheduleSlots(appt: BookingCardItem, dateStr: string) {
    setRescheduleDate(dateStr);
    setSelectedSlotIso("");
    setLoadingSlots(true);
    try {
      const qs = new URLSearchParams({
        serviceIds: appt.services.map((s) => s.serviceId).join(","),
        staffId: appt.staff.id,
        date: dateStr,
        excludeAppointmentId: appt.id,
      });
      const res = await fetch(`/api/availability?${qs.toString()}`);
      const data = await res.json();
      setSlots(data.slots ?? []);
    } finally {
      setLoadingSlots(false);
    }
  }

  async function confirmReschedule() {
    if (!rescheduleTarget || !selectedSlotIso) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/bookings/${rescheduleTarget.id}/reschedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startAtIso: selectedSlotIso,
          staffId: rescheduleTarget.staff.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Reschedule failed");
        return;
      }
      toast.success("Appointment rescheduled");
      setRescheduleTarget(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function submitReview() {
    if (!reviewTarget) return;
    setBusy(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId: reviewTarget.id,
          rating,
          comment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Could not submit review");
        return;
      }
      toast.success("Thank you for your review");
      setReviewTarget(null);
      setComment("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const renderCard = (appt: BookingCardItem, isUpcoming: boolean) => (
    <article key={appt.id} className="app-card space-y-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="font-mono text-xs text-muted-foreground">{appt.bookingCode}</span>
          <h3 className="text-base font-semibold tracking-tight">
            {appt.services.map((s) => s.serviceName).join(", ")}
          </h3>
          <p className="text-xs text-muted-foreground">with {appt.staff.name}</p>
        </div>
        <Badge
          variant={appt.status === "CONFIRMED" || appt.status === "COMPLETED" ? "default" : "secondary"}
          className="rounded-full text-[11px]"
        >
          {appt.status.replace("_", " ")}
        </Badge>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/50 px-3 py-2 text-xs">
        <span className="flex items-center gap-1.5 font-medium">
          <Clock className="size-3.5" />
          {formatDateInZone(appt.startAt, appt.timezone)} •{" "}
          {formatTimeInZone(appt.startAt, appt.timezone)}
        </span>
        <span className="font-mono font-semibold">
          {formatPrice(appt.totalPaise)}
          {appt.amountDuePaise > 0 ? ` (Due ${formatPrice(appt.amountDuePaise)})` : " • Paid"}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {isUpcoming ? (
          <>
            <Button
              variant="outline"
              size="sm"
              className="rounded-full text-xs"
              onClick={() => {
                const d = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);
                setRescheduleTarget(appt);
                loadRescheduleSlots(appt, d);
              }}
            >
              <CalendarClock className="mr-1.5 size-3.5" /> Reschedule
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="rounded-full text-xs text-destructive hover:text-destructive"
              onClick={() => setCancelTarget(appt)}
            >
              <CalendarX2 className="mr-1.5 size-3.5" /> Cancel
            </Button>
          </>
        ) : appt.status === "COMPLETED" && !appt.review ? (
          <Button
            variant="outline"
            size="sm"
            className="rounded-full text-xs"
            onClick={() => setReviewTarget(appt)}
          >
            <MessageSquarePlus className="mr-1.5 size-3.5" /> Leave Review
          </Button>
        ) : null}

        <Button asChild variant="ghost" size="sm" className="ml-auto rounded-full text-xs">
          <Link href={`/book/success/${appt.id}`}>Receipt</Link>
        </Button>
      </div>
    </article>
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My Bookings</h1>
          <p className="text-xs text-muted-foreground">Upcoming visits, reschedules, and receipts.</p>
        </div>
        <Button asChild size="sm" className="rounded-full">
          <Link href="/book">New Booking</Link>
        </Button>
      </div>

      <Tabs defaultValue="upcoming" className="space-y-4">
        <TabsList className="grid w-full max-w-xs grid-cols-2 rounded-xl">
          <TabsTrigger value="upcoming" className="rounded-lg text-xs">
            Upcoming ({upcoming.length})
          </TabsTrigger>
          <TabsTrigger value="history" className="rounded-lg text-xs">
            History ({history.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="upcoming" className="space-y-3">
          {upcoming.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="No upcoming appointments"
              description="Ready for a refresh? Pick a service and reserve your preferred slot."
              action={
                <Button asChild className="rounded-full">
                  <Link href="/book">Book Appointment</Link>
                </Button>
              }
            />
          ) : (
            upcoming.map((a) => renderCard(a, true))
          )}
        </TabsContent>

        <TabsContent value="history" className="space-y-3">
          {history.length === 0 ? (
            <EmptyState
              icon={Clock}
              title="No past visits yet"
              description="Your completed treatments and payment receipts will appear here."
            />
          ) : (
            history.map((a) => renderCard(a, false))
          )}
        </TabsContent>
      </Tabs>

      {/* Cancel Dialog */}
      <Dialog open={Boolean(cancelTarget)} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Cancel {cancelTarget?.bookingCode}?</DialogTitle>
            <DialogDescription>
              This frees your slot immediately. Cancellations must be at least 4 hours prior.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="cancel-reason">Reason (optional)</Label>
            <Input
              id="cancel-reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Schedule conflict..."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelTarget(null)}>
              Keep Slot
            </Button>
            <Button variant="destructive" onClick={confirmCancel} disabled={busy}>
              {busy ? "Cancelling..." : "Confirm Cancel"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reschedule Dialog */}
      <Dialog
        open={Boolean(rescheduleTarget)}
        onOpenChange={(o) => !o && setRescheduleTarget(null)}
      >
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Reschedule {rescheduleTarget?.bookingCode}</DialogTitle>
            <DialogDescription>
              Pick a new date and open slot with {rescheduleTarget?.staff.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="resch-date">Date</Label>
              <Input
                id="resch-date"
                type="date"
                value={rescheduleDate}
                onChange={(e) =>
                  rescheduleTarget && loadRescheduleSlots(rescheduleTarget, e.target.value)
                }
              />
            </div>
            <div className="grid max-h-48 grid-cols-3 gap-2 overflow-y-auto">
              {loadingSlots ? (
                <p className="col-span-3 text-xs text-muted-foreground">Loading slots...</p>
              ) : slots.length === 0 ? (
                <p className="col-span-3 text-xs text-muted-foreground">No slots on this date.</p>
              ) : (
                slots.map((s) => (
                  <Button
                    key={s.startAtIso}
                    type="button"
                    size="sm"
                    variant={selectedSlotIso === s.startAtIso ? "default" : "outline"}
                    className="font-mono text-xs"
                    onClick={() => setSelectedSlotIso(s.startAtIso)}
                  >
                    {s.label}
                  </Button>
                ))
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRescheduleTarget(null)}>
              Close
            </Button>
            <Button onClick={confirmReschedule} disabled={!selectedSlotIso || busy}>
              {busy ? "Updating..." : "Confirm New Time"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Review Dialog */}
      <Dialog open={Boolean(reviewTarget)} onOpenChange={(o) => !o && setReviewTarget(null)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Share Your Experience</DialogTitle>
            <DialogDescription>
              Verified review for {reviewTarget?.services.map((s) => s.serviceName).join(", ")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-1"
                  aria-label={`Rate ${star} stars`}
                >
                  <Star
                    className={`size-6 ${star <= rating ? "fill-amber-500 text-amber-500" : "text-muted-foreground"}`}
                  />
                </button>
              ))}
            </div>
            <Textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="How was your visit and stylist experience?"
            />
          </div>
          <DialogFooter>
            <Button onClick={submitReview} disabled={comment.trim().length < 10 || busy}>
              {busy ? "Posting..." : "Submit Review"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
