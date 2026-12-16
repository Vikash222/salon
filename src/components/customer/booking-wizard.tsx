"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Tag,
  User,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  GenderSegmentPills,
  persistGenderPreference,
} from "@/components/customer/gender-switcher";
import { SalonImage } from "@/components/shared/salon-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { formatDuration, formatPrice } from "@/lib/format";
import type { GenderSegmentType } from "@/lib/gender";
import { cn } from "@/lib/utils";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (res: unknown) => void) => void;
    };
  }
}

export interface WizardService {
  id: string;
  segment: GenderSegmentType;
  name: string;
  shortDesc: string | null;
  durationMin: number;
  pricePaise: number;
  discountPricePaise: number | null;
  imageUrl: string | null;
  category: { id: string; name: string };
  staffIds: string[];
}

export interface WizardStaff {
  id: string;
  segment: GenderSegmentType;
  name: string;
  title: string;
  specialty: string | null;
  rating: number;
  avatarUrl: string | null;
  serviceIds: string[];
}

export interface WizardSalonConfig {
  name: string;
  timezone: string;
  advanceBookingDays: number;
  allowAdvancePayment: boolean;
  advancePaymentPercent: number;
  allowPayAtSalon: boolean;
  businessHours: Record<string, { isOpen: boolean; open: string; close: string }>;
}

interface SlotItem {
  startAtIso: string;
  endAtIso: string;
  label: string;
  availableStaffIds: string[];
  recommendedStaffId: string;
}

const STEPS = [
  "Service",
  "Stylist",
  "Date",
  "Time Slot",
  "Details",
  "Payment",
  "Confirm",
] as const;

const customerSchema = z.object({
  customerName: z.string().trim().min(2, "Full name is required"),
  customerEmail: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  customerPhone: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{10,15}$/, "Enter a valid 10–15 digit phone number"),
  notes: z.string().max(400).optional(),
});

type CustomerFormValues = z.infer<typeof customerSchema>;

function toYyyyMmDd(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function BookingWizard({
  allowedSegments,
  initialSegment,
  services,
  staff,
  coupons = [],
  salon,
  initialServiceId,
  initialStaffId,
  initialUser,
  razorpayConfigured,
}: {
  allowedSegments: GenderSegmentType[];
  initialSegment: GenderSegmentType;
  services: WizardService[];
  staff: WizardStaff[];
  coupons?: Array<{ code: string; title: string; segment: GenderSegmentType }>;
  salon: WizardSalonConfig;
  initialServiceId?: string;
  initialStaffId?: string;
  initialUser: { name: string; email: string | null; phone: string | null } | null;
  razorpayConfigured: boolean;
}) {
  const router = useRouter();
  const [activeSegment, setActiveSegment] = useState<GenderSegmentType>(initialSegment);
  const [step, setStep] = useState(initialServiceId ? 2 : 1);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(
    initialServiceId ? [initialServiceId] : [],
  );
  const [selectedStaffId, setSelectedStaffId] = useState<string>(initialStaffId ?? "any");
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return toYyyyMmDd(tomorrow, salon.timezone);
  });
  const [anchorNow] = useState(() => Date.now());
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [loadedSlotKey, setLoadedSlotKey] = useState("");
  const [selectedSlot, setSelectedSlot] = useState<SlotItem | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountPaise: number } | null>(
    null,
  );
  const [paymentMode, setPaymentMode] = useState<"ONLINE_FULL" | "ONLINE_ADVANCE" | "PAY_AT_SALON">(
    salon.allowPayAtSalon ? "PAY_AT_SALON" : "ONLINE_FULL",
  );
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      customerName: initialUser?.name ?? "",
      customerEmail: initialUser?.email ?? "",
      customerPhone: initialUser?.phone ?? "",
      notes: "",
    },
  });

  const segmentServices = useMemo(
    () => services.filter((s) => s.segment === activeSegment),
    [services, activeSegment],
  );

  const segmentStaff = useMemo(
    () => staff.filter((m) => m.segment === activeSegment),
    [staff, activeSegment],
  );

  const segmentCoupons = useMemo(
    () => coupons.filter((c) => c.segment === activeSegment),
    [coupons, activeSegment],
  );

  const selectedServices = useMemo(
    () => segmentServices.filter((s) => selectedServiceIds.includes(s.id)),
    [segmentServices, selectedServiceIds],
  );

  const qualifiedStaff = useMemo(() => {
    if (selectedServiceIds.length === 0) return segmentStaff;
    return segmentStaff.filter((member) =>
      selectedServiceIds.every((svcId) => member.serviceIds.includes(svcId)),
    );
  }, [segmentStaff, selectedServiceIds]);

  function handleSegmentSwitch(nextSegment: GenderSegmentType) {
    if (nextSegment === activeSegment) return;
    setActiveSegment(nextSegment);
    persistGenderPreference(nextSegment);
    // Strict category isolation: reset chosen services, staff, slot, and coupon on switch
    setSelectedServiceIds([]);
    setSelectedStaffId("any");
    setSelectedSlot(null);
    setSlots([]);
    setAppliedCoupon(null);
    setCouponInput("");
  }

  const totalDurationMin = selectedServices.reduce((s, item) => s + item.durationMin, 0);
  const subtotalPaise = selectedServices.reduce(
    (s, item) => s + (item.discountPricePaise ?? item.pricePaise),
    0,
  );
  const discountPaise = Math.min(appliedCoupon?.discountPaise ?? 0, subtotalPaise);
  const totalPaise = Math.max(0, subtotalPaise - discountPaise);
  const dueNowPaise =
    paymentMode === "ONLINE_FULL"
      ? totalPaise
      : paymentMode === "ONLINE_ADVANCE"
        ? Math.max(100, Math.round((totalPaise * salon.advancePaymentPercent) / 100))
        : 0;

  const currentSlotKey = `${activeSegment}:${selectedServiceIds.join(",")}:${selectedDate}:${selectedStaffId}`;
  const loadingSlots = step === 4 && loadedSlotKey !== currentSlotKey;

  const dateStrip = useMemo(() => {
    return Array.from({ length: 14 }).map((_, i) => {
      const d = new Date(anchorNow + i * 24 * 60 * 60 * 1000);
      const iso = toYyyyMmDd(d, salon.timezone);
      const dayLabel = new Intl.DateTimeFormat("en-US", {
        timeZone: salon.timezone,
        weekday: "short",
      }).format(d);
      const dayNum = new Intl.DateTimeFormat("en-US", {
        timeZone: salon.timezone,
        day: "numeric",
      }).format(d);
      const monthLabel = new Intl.DateTimeFormat("en-US", {
        timeZone: salon.timezone,
        month: "short",
      }).format(d);
      return { iso, dayLabel, dayNum, monthLabel };
    });
  }, [anchorNow, salon.timezone]);

  useEffect(() => {
    if (step !== 4 || selectedServiceIds.length === 0) return;
    let active = true;

    const qs = new URLSearchParams({
      serviceIds: selectedServiceIds.join(","),
      date: selectedDate,
      segment: activeSegment,
      ...(selectedStaffId !== "any" ? { staffId: selectedStaffId } : {}),
    });

    fetch(`/api/availability?${qs.toString()}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load slots");
        return res.json();
      })
      .then((data: { slots: SlotItem[] }) => {
        if (active) {
          setSlots(data.slots ?? []);
          setSelectedSlot(null);
          setLoadedSlotKey(currentSlotKey);
        }
      })
      .catch(() => {
        if (active) {
          setSlots([]);
          setSelectedSlot(null);
          setLoadedSlotKey(currentSlotKey);
          toast.error("Could not fetch live availability");
        }
      });

    return () => {
      active = false;
    };
  }, [step, activeSegment, selectedServiceIds, selectedDate, selectedStaffId, currentSlotKey]);

  const toggleService = (id: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
    setAppliedCoupon(null);
  };

  async function applyCoupon() {
    if (!couponInput.trim()) return;
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: couponInput.trim(),
          subtotalPaise,
          segment: activeSegment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Invalid coupon");
        return;
      }
      setAppliedCoupon({ code: data.code, discountPaise: data.discountPaise });
      toast.success(`${data.code} applied (-${formatPrice(data.discountPaise)})`);
    } catch {
      toast.error("Could not validate coupon");
    }
  }

  async function handleNext() {
    if (step === 1 && selectedServiceIds.length === 0) {
      toast.error("Select at least one treatment to continue");
      return;
    }
    if (step === 4 && !selectedSlot) {
      toast.error("Please select an available time slot");
      return;
    }
    if (step === 5) {
      const valid = await form.trigger();
      if (!valid) return;
    }
    setStep((s) => Math.min(7, s + 1));
  }

  async function handleConfirmBooking() {
    if (!selectedSlot) return;
    const customer = form.getValues();
    setSubmitting(true);

    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          segment: activeSegment,
          serviceIds: selectedServiceIds,
          staffId: selectedStaffId === "any" ? undefined : selectedStaffId,
          startAtIso: selectedSlot.startAtIso,
          customerName: customer.customerName,
          customerEmail: customer.customerEmail || "",
          customerPhone: customer.customerPhone,
          notes: customer.notes || "",
          couponCode: appliedCoupon?.code,
          paymentMode,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Booking failed");
        setSubmitting(false);
        return;
      }

      if (!data.requiresPayment) {
        toast.success("Appointment confirmed");
        router.push(`/book/success/${data.appointmentId}`);
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        toast.error("Unable to load Razorpay Checkout. Check network connection.");
        await fetch("/api/payments/razorpay/fail", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            appointmentId: data.appointmentId,
            reason: "Razorpay Checkout script failed to load",
          }),
        });
        setSubmitting(false);
        return;
      }

      const order = data.razorpayOrder;
      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency,
        name: order.salonName,
        description: `Booking ${order.bookingCode}`,
        order_id: order.orderId,
        prefill: {
          name: order.customerName,
          email: order.customerEmail,
          contact: order.customerPhone,
        },
        theme: { color: "#1C1917" },
        modal: {
          ondismiss: async () => {
            await fetch("/api/payments/razorpay/fail", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                appointmentId: data.appointmentId,
                reason: "Checkout closed before payment completion",
              }),
            });
            toast.info("Payment cancelled and slot released");
            setSubmitting(false);
          },
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const verifyRes = await fetch("/api/payments/razorpay/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              appointmentId: data.appointmentId,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            }),
          });
          if (!verifyRes.ok) {
            const verifyErr = await verifyRes.json().catch(() => ({}));
            toast.error(verifyErr.error?.message || "Payment signature verification failed");
            setSubmitting(false);
            return;
          }
          toast.success("Payment verified & appointment confirmed");
          router.push(`/book/success/${data.appointmentId}`);
        },
      });

      rzp.on("payment.failed", async () => {
        await fetch("/api/payments/razorpay/fail", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            appointmentId: data.appointmentId,
            reason: "Razorpay payment failed",
          }),
        });
        toast.error("Payment failed. Please try another method.");
        setSubmitting(false);
      });

      rzp.open();
    } catch {
      toast.error("Unable to complete booking");
      setSubmitting(false);
    }
  }

  const chosenStaff =
    selectedStaffId === "any"
      ? staff.find((s) => s.id === selectedSlot?.recommendedStaffId)
      : staff.find((s) => s.id === selectedStaffId);

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-28 md:pb-10">
      {/* Header + Progress Stepper */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => (step > 1 ? setStep(step - 1) : router.back())}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" /> {step > 1 ? "Previous step" : "Back"}
          </button>
          <span className="font-mono text-xs font-medium text-muted-foreground">
            Step {step} of {STEPS.length} • {STEPS[step - 1]}
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5" aria-label="Booking progress">
          {STEPS.map((label, idx) => (
            <div
              key={label}
              title={label}
              className={cn(
                "h-1.5 rounded-full transition-colors",
                idx + 1 <= step ? "bg-primary" : "bg-border",
              )}
            />
          ))}
        </div>
      </div>

      {/* Step Content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -10 }}
          transition={{ duration: 0.18 }}
          className="space-y-4"
        >
          {step === 1 && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="text-xl font-semibold tracking-tight">
                    Choose {activeSegment === "MEN" ? "Men's" : "Women's"} Treatments
                  </h1>
                  <p className="text-xs text-muted-foreground">
                    Select one or more services for your session.
                  </p>
                </div>
                <GenderSegmentPills
                  allowedSegments={allowedSegments}
                  activeSegment={activeSegment}
                  onSelect={handleSegmentSwitch}
                />
              </div>
              <div className="space-y-2.5">
                {segmentServices.map((svc) => {
                  const selected = selectedServiceIds.includes(svc.id);
                  const price = svc.discountPricePaise ?? svc.pricePaise;
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => toggleService(svc.id)}
                      className={cn(
                        "app-card flex w-full items-center justify-between gap-3 p-3.5 text-left transition-all",
                        selected && "border-primary ring-1 ring-primary",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-muted">
                          <SalonImage
                            src={svc.imageUrl || "/images/salon/service-hair.png"}
                            alt={svc.name}
                            fill
                            sizes="56px"
                            className="object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{svc.name}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {svc.category.name} • {formatDuration(svc.durationMin)}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="font-mono text-sm font-semibold">{formatPrice(price)}</span>
                        <span
                          className={cn(
                            "flex size-6 items-center justify-center rounded-full border",
                            selected
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background",
                          )}
                        >
                          {selected ? <Check className="size-3.5" /> : null}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {step === 2 && (
            <section className="space-y-3">
              <div>
                <h1 className="text-xl font-semibold tracking-tight">Select Specialist</h1>
                <p className="text-xs text-muted-foreground">
                  Choose a preferred artisan or match automatically.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedStaffId("any")}
                className={cn(
                  "app-card flex w-full items-center justify-between gap-3 p-4 text-left",
                  selectedStaffId === "any" && "border-primary ring-1 ring-primary",
                )}
              >
                <div className="flex items-center gap-3">
                  <span className="flex size-11 items-center justify-center rounded-full bg-secondary text-foreground">
                    <Users className="size-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">Any Available Specialist</p>
                    <p className="text-xs text-muted-foreground">
                      Maximum slot availability &amp; instant match
                    </p>
                  </div>
                </div>
                <Badge variant="secondary" className="rounded-full text-[11px]">
                  Recommended
                </Badge>
              </button>

              <div className="space-y-2.5">
                {qualifiedStaff.map((member) => {
                  const active = selectedStaffId === member.id;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => setSelectedStaffId(member.id)}
                      className={cn(
                        "app-card flex w-full items-center justify-between gap-3 p-3.5 text-left",
                        active && "border-primary ring-1 ring-primary",
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative size-11 overflow-hidden rounded-full bg-muted">
                          <SalonImage
                            src={member.avatarUrl || "/images/salon/service-hair.png"}
                            alt={member.name}
                            fill
                            sizes="44px"
                            className="object-cover"
                          />
                        </div>
                        <div>
                          <p className="text-sm font-semibold">{member.name}</p>
                          <p className="text-xs text-muted-foreground">{member.title}</p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold">
                        <Star className="size-3.5 fill-amber-500 text-amber-500" />
                        {member.rating.toFixed(1)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {step === 3 && (
            <section className="space-y-4">
              <div>
                <h1 className="text-xl font-semibold tracking-tight">Select Date</h1>
                <p className="text-xs text-muted-foreground">
                  Pick a date within the next {salon.advanceBookingDays} days.
                </p>
              </div>

              <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
                {dateStrip.map((d) => {
                  const active = selectedDate === d.iso;
                  return (
                    <button
                      key={d.iso}
                      type="button"
                      onClick={() => setSelectedDate(d.iso)}
                      className={cn(
                        "app-card flex w-16 shrink-0 flex-col items-center py-3 transition-colors",
                        active && "border-primary bg-primary text-primary-foreground",
                      )}
                    >
                      <span className="text-[11px] opacity-75">{d.dayLabel}</span>
                      <span className="mt-0.5 text-lg font-semibold">{d.dayNum}</span>
                      <span className="text-[10px] opacity-75">{d.monthLabel}</span>
                    </button>
                  );
                })}
              </div>

              <div className="app-card flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Selected Date</p>
                  <p className="font-mono text-sm font-semibold">{selectedDate}</p>
                </div>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="rounded-full">
                      <CalendarDays className="mr-1.5 size-4" /> Full Calendar
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="end">
                    <Calendar
                      mode="single"
                      selected={new Date(`${selectedDate}T12:00:00Z`)}
                      onSelect={(day) => {
                        if (day) setSelectedDate(toYyyyMmDd(day, salon.timezone));
                      }}
                      disabled={(date) => {
                        const todayStart = new Date();
                        todayStart.setHours(0, 0, 0, 0);
                        const max = new Date(
                          todayStart.getTime() + salon.advanceBookingDays * 86400_000,
                        );
                        return date < todayStart || date > max;
                      }}
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </section>
          )}

          {step === 4 && (
            <section className="space-y-4">
              <div>
                <h1 className="text-xl font-semibold tracking-tight">Available Time Slots</h1>
                <p className="text-xs text-muted-foreground">
                  Live slots for {selectedDate} • {formatDuration(totalDurationMin)}
                </p>
              </div>

              {loadingSlots ? (
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <Skeleton key={i} className="h-11 rounded-xl" />
                  ))}
                </div>
              ) : slots.length === 0 ? (
                <div className="app-card p-6 text-center">
                  <Clock className="mx-auto mb-2 size-6 text-muted-foreground" />
                  <p className="text-sm font-semibold">No open slots on {selectedDate}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Try choosing another date or selecting &ldquo;Any Available Specialist&rdquo;.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-4 rounded-full"
                    onClick={() => setStep(3)}
                  >
                    Change Date
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                  {slots.map((slot) => {
                    const active = selectedSlot?.startAtIso === slot.startAtIso;
                    return (
                      <button
                        key={slot.startAtIso}
                        type="button"
                        onClick={() => setSelectedSlot(slot)}
                        className={cn(
                          "app-card h-11 px-2 font-mono text-xs font-semibold transition-all",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "hover:border-foreground/40",
                        )}
                      >
                        {slot.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {step === 5 && (
            <section className="space-y-4">
              <div>
                <h1 className="text-xl font-semibold tracking-tight">Guest Details</h1>
                <p className="text-xs text-muted-foreground">
                  Confirmation &amp; reminders will be sent here.
                </p>
              </div>

              <div className="app-card space-y-4 p-4 sm:p-5">
                <div className="space-y-1.5">
                  <Label htmlFor="customerName">Full Name</Label>
                  <Input
                    id="customerName"
                    placeholder="Ananya Sharma"
                    {...form.register("customerName")}
                  />
                  {form.formState.errors.customerName ? (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.customerName.message}
                    </p>
                  ) : null}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="customerPhone">Phone Number</Label>
                    <Input
                      id="customerPhone"
                      placeholder="+919900112233"
                      {...form.register("customerPhone")}
                    />
                    {form.formState.errors.customerPhone ? (
                      <p className="text-xs text-destructive">
                        {form.formState.errors.customerPhone.message}
                      </p>
                    ) : null}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="customerEmail">Email (Optional)</Label>
                    <Input
                      id="customerEmail"
                      type="email"
                      placeholder="you@example.com"
                      {...form.register("customerEmail")}
                    />
                    {form.formState.errors.customerEmail ? (
                      <p className="text-xs text-destructive">
                        {form.formState.errors.customerEmail.message}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="notes">Preferences or Notes</Label>
                  <Textarea
                    id="notes"
                    rows={2}
                    placeholder="Allergies, hair goals, or stylist notes..."
                    {...form.register("notes")}
                  />
                </div>

                <div className="border-t border-border/70 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor="coupon">Promo Code</Label>
                    {segmentCoupons.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {segmentCoupons.slice(0, 2).map((c) => (
                          <button
                            key={c.code}
                            type="button"
                            onClick={() => setCouponInput(c.code)}
                            className="rounded-full border border-border bg-muted/50 px-2.5 py-0.5 font-mono text-[10px] font-semibold hover:bg-secondary"
                          >
                            {c.code}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <div className="mt-1.5 flex gap-2">
                    <div className="relative flex-1">
                      <Tag className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="coupon"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        placeholder={segmentCoupons[0]?.code ?? "PROMO15"}
                        className="pl-9 font-mono uppercase"
                      />
                    </div>
                    <Button type="button" variant="outline" onClick={applyCoupon}>
                      Apply
                    </Button>
                  </div>
                  {appliedCoupon ? (
                    <p className="mt-1.5 text-xs font-medium text-emerald-700">
                      Applied {appliedCoupon.code}: saving {formatPrice(appliedCoupon.discountPaise)}
                    </p>
                  ) : null}
                </div>
              </div>
            </section>
          )}

          {step === 6 && (
            <section className="space-y-4">
              <div>
                <h1 className="text-xl font-semibold tracking-tight">Payment Method</h1>
                <p className="text-xs text-muted-foreground">
                  Choose online instant checkout or pay at the studio desk.
                </p>
              </div>

              <div className="space-y-2.5">
                {razorpayConfigured ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setPaymentMode("ONLINE_FULL")}
                      className={cn(
                        "app-card flex w-full items-center justify-between p-4 text-left",
                        paymentMode === "ONLINE_FULL" && "border-primary ring-1 ring-primary",
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <CreditCard className="size-5" />
                        <div>
                          <p className="text-sm font-semibold">Pay Full Online (Razorpay)</p>
                          <p className="text-xs text-muted-foreground">
                            UPI, Cards, NetBanking • Instant digital receipt
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-semibold">
                        {formatPrice(totalPaise)}
                      </span>
                    </button>

                    {salon.allowAdvancePayment ? (
                      <button
                        type="button"
                        onClick={() => setPaymentMode("ONLINE_ADVANCE")}
                        className={cn(
                          "app-card flex w-full items-center justify-between p-4 text-left",
                          paymentMode === "ONLINE_ADVANCE" && "border-primary ring-1 ring-primary",
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <Sparkles className="size-5" />
                          <div>
                            <p className="text-sm font-semibold">
                              Pay {salon.advancePaymentPercent}% Advance Now
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Remaining balance payable after treatment
                            </p>
                          </div>
                        </div>
                        <span className="font-mono text-sm font-semibold">
                          {formatPrice(
                            Math.max(100, Math.round((totalPaise * salon.advancePaymentPercent) / 100)),
                          )}
                        </span>
                      </button>
                    ) : null}
                  </>
                ) : (
                  <div className="rounded-xl border border-amber-900/20 bg-accent/50 px-4 py-3 text-xs text-accent-foreground">
                    Razorpay API keys are not configured in `.env` yet. Use Pay at Salon or add Razorpay test keys to enable online checkout.
                  </div>
                )}

                {salon.allowPayAtSalon ? (
                  <button
                    type="button"
                    onClick={() => setPaymentMode("PAY_AT_SALON")}
                    className={cn(
                      "app-card flex w-full items-center justify-between p-4 text-left",
                      paymentMode === "PAY_AT_SALON" && "border-primary ring-1 ring-primary",
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <Store className="size-5" />
                      <div>
                        <p className="text-sm font-semibold">Pay at Salon</p>
                        <p className="text-xs text-muted-foreground">
                          Reserve your slot now, pay via UPI or card after visit
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-semibold">{formatPrice(totalPaise)}</span>
                  </button>
                ) : null}
              </div>
            </section>
          )}

          {step === 7 && (
            <section className="space-y-4">
              <div>
                <h1 className="text-xl font-semibold tracking-tight">Review &amp; Confirm</h1>
                <p className="text-xs text-muted-foreground">
                  Verify your slot details before locking the appointment.
                </p>
              </div>

              <div className="app-card space-y-4 p-4 sm:p-5">
                <div className="space-y-2">
                  {selectedServices.map((svc) => (
                    <div key={svc.id} className="flex items-center justify-between text-sm">
                      <span className="font-medium">
                        {svc.name}{" "}
                        <span className="text-xs text-muted-foreground">
                          ({formatDuration(svc.durationMin)})
                        </span>
                      </span>
                      <span className="font-mono">
                        {formatPrice(svc.discountPricePaise ?? svc.pricePaise)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-2 border-t border-border/70 pt-3 text-sm">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <User className="size-3.5" /> Specialist
                    </span>
                    <span className="font-medium text-foreground">
                      {chosenStaff?.name ?? "Matched Specialist"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <CalendarDays className="size-3.5" /> Date &amp; Time
                    </span>
                    <span className="font-mono text-xs font-semibold text-foreground">
                      {selectedDate} • {selectedSlot?.label}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-border/70 pt-3 text-sm">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal</span>
                    <span className="font-mono">{formatPrice(subtotalPaise)}</span>
                  </div>
                  {discountPaise > 0 ? (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount ({appliedCoupon?.code})</span>
                      <span className="font-mono">-{formatPrice(discountPaise)}</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between pt-1 text-base font-semibold">
                    <span>{dueNowPaise > 0 ? "Payable Now" : "Total Due at Salon"}</span>
                    <span className="font-mono">
                      {formatPrice(dueNowPaise > 0 ? dueNowPaise : totalPaise)}
                    </span>
                  </div>
                </div>

                <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <ShieldCheck className="size-3.5 text-emerald-700" />
                  Protected by server-side slot locking &amp; HMAC-verified checkout.
                </p>
              </div>
            </section>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Sticky Bottom Action Bar */}
      <div className="fixed inset-x-0 bottom-16 z-30 border-t border-border/80 bg-card/95 px-4 py-3 backdrop-blur-xl md:sticky md:bottom-4 md:rounded-2xl md:border md:shadow-sm">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div>
            <p className="text-xs text-muted-foreground">
              {selectedServices.length} service{selectedServices.length === 1 ? "" : "s"} •{" "}
              {formatDuration(totalDurationMin)}
            </p>
            <p className="font-mono text-base font-semibold">{formatPrice(totalPaise)}</p>
          </div>

          {step < 7 ? (
            <Button
              size="lg"
              className="rounded-full px-7"
              onClick={handleNext}
              disabled={step === 1 && selectedServiceIds.length === 0}
            >
              Continue
            </Button>
          ) : (
            <Button
              size="lg"
              className="rounded-full px-7"
              onClick={handleConfirmBooking}
              disabled={submitting}
            >
              <CheckCircle2 className="mr-1.5 size-4" />
              {submitting
                ? "Confirming..."
                : paymentMode === "PAY_AT_SALON"
                  ? "Confirm Booking"
                  : `Pay ${formatPrice(dueNowPaise)}`}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
