import { Calendar, CheckCircle2, Clock, Download, MapPin, Phone, User } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateInZone, formatPrice, formatTimeInZone } from "@/lib/format";
import { prisma } from "@/server/db/prisma";

export default function BookingSuccessPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto h-96 max-w-lg rounded-2xl" />}>
      <BookingSuccessContent params={params} />
    </Suspense>
  );
}

async function BookingSuccessContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const appt = await prisma.appointment.findUnique({
    where: { id },
    include: {
      staff: true,
      services: true,
      payments: { orderBy: { createdAt: "desc" } },
      salon: true,
    },
  });
  if (!appt) notFound();

  const latestPayment = appt.payments[0];

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <div className="app-card space-y-4 p-6 text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
          <CheckCircle2 className="size-8" />
        </div>
        <div>
          <Badge variant="secondary" className="rounded-full font-mono text-xs">
            {appt.bookingCode}
          </Badge>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Appointment Confirmed</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            We&apos;ve reserved your slot at {appt.salon.name}.
          </p>
        </div>

        <div className="space-y-3 rounded-2xl border border-border/70 bg-muted/35 p-4 text-left text-sm">
          <div className="flex items-start justify-between gap-2">
            <span className="text-muted-foreground">Services</span>
            <span className="text-right font-medium">
              {appt.services.map((s) => s.serviceName).join(", ")}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Calendar className="size-3.5" /> Date
            </span>
            <span className="font-medium">{formatDateInZone(appt.startAt, appt.timezone)}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Clock className="size-3.5" /> Time
            </span>
            <span className="font-mono text-xs font-semibold">
              {formatTimeInZone(appt.startAt, appt.timezone)} –{" "}
              {formatTimeInZone(appt.endAt, appt.timezone)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <User className="size-3.5" /> Specialist
            </span>
            <span className="font-medium">{appt.staff.name}</span>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
            <span className="text-muted-foreground">Payment Status</span>
            <Badge variant={appt.amountDuePaise === 0 ? "default" : "secondary"} className="rounded-full">
              {latestPayment?.status ?? appt.paymentMode} • Paid {formatPrice(appt.amountPaidPaise)}
            </Badge>
          </div>
          {appt.amountDuePaise > 0 ? (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">Balance at Studio</span>
              <span className="font-mono font-semibold">{formatPrice(appt.amountDuePaise)}</span>
            </div>
          ) : null}
        </div>

        <div className="space-y-1.5 rounded-2xl border border-border/70 p-4 text-left text-xs text-muted-foreground">
          <p className="flex items-start gap-2 font-medium text-foreground">
            <MapPin className="mt-0.5 size-3.5 shrink-0" />
            {appt.salon.addressLine1}, {appt.salon.city}
          </p>
          <p className="flex items-center gap-2">
            <Phone className="size-3.5 shrink-0" /> {appt.salon.phone}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Button asChild variant="outline" className="flex-1 rounded-full">
            <a href={`/api/bookings/${appt.id}/ics`} download={`${appt.bookingCode}.ics`}>
              <Download className="mr-1.5 size-4" /> Add to Calendar
            </a>
          </Button>
          <Button asChild className="flex-1 rounded-full">
            <Link href="/my-bookings">View My Bookings</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
