import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { PaymentMode } from "@/generated/prisma/client";
import { ConflictError, ForbiddenError, ValidationError } from "@/lib/errors";
import { prisma } from "@/server/db/prisma";
import { assertSalonOwnership } from "@/server/tenant/resolve-salon";
import { getSalonAvailability } from "./availability.service";
import { cancelCustomerAppointment, createTransactionalBooking } from "./booking.service";

const createdIds: string[] = [];

afterAll(async () => {
  if (createdIds.length > 0) {
    await prisma.appointment.deleteMany({ where: { id: { in: createdIds } } });
  }
  await prisma.$disconnect();
});

describe("PostgreSQL booking engine integration", () => {
  it("creates an appointment atomically and prevents double booking the exact same staff & slot", async () => {
    const service = await prisma.service.findFirst({
      where: { slug: "biab-architectural-manicure", isActive: true },
      include: { staffServices: true },
    });
    const staffId = service?.staffServices[0]?.staffId;
    expect(service).toBeTruthy();
    expect(staffId).toBeTruthy();

    // Pick a date 10 days ahead to avoid existing seed records
    const future = new Date(Date.now() + 10 * 86400_000);
    const dateStr = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(future);

    const availability = await getSalonAvailability({
      serviceIds: [service!.id],
      staffId: staffId!,
      dateStr,
    });
    // In case that day happens to be the stylist's weekly off day, advance +1 day
    let targetAvailability = availability;
    if (targetAvailability.slots.length === 0) {
      const nextDay = new Date(future.getTime() + 86400_000);
      const nextStr = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(nextDay);
      targetAvailability = await getSalonAvailability({
        serviceIds: [service!.id],
        staffId: staffId!,
        dateStr: nextStr,
      });
    }

    expect(targetAvailability.slots.length).toBeGreaterThan(0);
    const slot = targetAvailability.slots[0];

    const first = await createTransactionalBooking({
      actorUserId: null,
      serviceIds: [service!.id],
      staffId: staffId!,
      startAtIso: slot.startAtIso,
      customerName: "Integration Test Guest",
      customerEmail: "ananya@example.com",
      customerPhone: "+919900112233",
      paymentMode: PaymentMode.PAY_AT_SALON,
    });
    createdIds.push(first.appointment.id);

    expect(first.appointment.status).toBe("CONFIRMED");
    expect(first.appointment.staffId).toBe(staffId);

    // Concurrent / duplicate booking for exact same staff + time must reject with ConflictError
    await expect(
      createTransactionalBooking({
        actorUserId: null,
        serviceIds: [service!.id],
        staffId: staffId!,
        startAtIso: slot.startAtIso,
        customerName: "Second Concurrent Guest",
        customerEmail: "rohan@example.com",
        customerPhone: "+919900112244",
        paymentMode: PaymentMode.PAY_AT_SALON,
      }),
    ).rejects.toThrowError(ConflictError);

    // Cancel frees the slot cleanly
    const cancelled = await cancelCustomerAppointment({
      appointmentId: first.appointment.id,
      actorUserId: first.appointment.customerId,
      reason: "Integration test cleanup",
    });
    expect(cancelled.status).toBe("CANCELLED");
  });

  it("enforces Men/Women separation, coupon isolation, businessType visibility, and tenant ownership", async () => {
    const salon = await prisma.salon.findUnique({ where: { slug: "main" } });
    expect(salon).toBeTruthy();

    const menService = await prisma.service.findFirst({
      where: { salonId: salon!.id, slug: "men-executive-taper-haircut", isActive: true },
      include: { staffServices: true },
    });
    const womenService = await prisma.service.findFirst({
      where: { salonId: salon!.id, slug: "biab-architectural-manicure", isActive: true },
      include: { staffServices: true },
    });
    expect(menService).toBeTruthy();
    expect(womenService).toBeTruthy();

    const future = new Date(Date.now() + 12 * 86400_000);
    const dateStr = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(future);

    // 1. Mixing Men and Women services in availability or booking must fail
    await expect(
      getSalonAvailability({
        salonId: salon!.id,
        serviceIds: [menService!.id, womenService!.id],
        dateStr,
      }),
    ).rejects.toThrowError(ValidationError);

    // 2. Find an open slot for Men's service
    let menAvail = await getSalonAvailability({
      salonId: salon!.id,
      segment: "MEN",
      serviceIds: [menService!.id],
      dateStr,
    });
    if (menAvail.slots.length === 0) {
      const nextDay = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(future.getTime() + 86400_000));
      menAvail = await getSalonAvailability({
        salonId: salon!.id,
        segment: "MEN",
        serviceIds: [menService!.id],
        dateStr: nextDay,
      });
    }
    expect(menAvail.slots.length).toBeGreaterThan(0);

    // 3. Using a WOMEN coupon on a MEN booking must fail
    await expect(
      createTransactionalBooking({
        salonId: salon!.id,
        segment: "MEN",
        actorUserId: null,
        serviceIds: [menService!.id],
        startAtIso: menAvail.slots[0].startAtIso,
        customerName: "Rohan Isolation Test",
        customerPhone: "+919900112255",
        couponCode: "WELCOME15",
        paymentMode: PaymentMode.PAY_AT_SALON,
      }),
    ).rejects.toThrowError(ValidationError);

    // 4. Create valid MEN booking, then disable MEN (WOMEN_ONLY mode): existing appointment remains intact while new MEN bookings fail
    const menBooking = await createTransactionalBooking({
      salonId: salon!.id,
      segment: "MEN",
      actorUserId: null,
      serviceIds: [menService!.id],
      startAtIso: menAvail.slots[0].startAtIso,
      customerName: "Rohan Isolation Test",
      customerPhone: "+919900112255",
      paymentMode: PaymentMode.PAY_AT_SALON,
    });
    createdIds.push(menBooking.appointment.id);
    expect(menBooking.appointment.segment).toBe("MEN");

    const origType = salon!.businessType;
    try {
      await prisma.salon.update({
        where: { id: salon!.id },
        data: { businessType: "WOMEN_ONLY" },
      });

      await expect(
        getSalonAvailability({
          salonId: salon!.id,
          serviceIds: [menService!.id],
          dateStr,
        }),
      ).rejects.toThrowError(ValidationError);

      // Existing MEN appointment remains readable and intact
      const persisted = await prisma.appointment.findUnique({
        where: { id: menBooking.appointment.id },
      });
      expect(persisted).toBeTruthy();
      expect(persisted?.segment).toBe("MEN");
    } finally {
      await prisma.salon.update({
        where: { id: salon!.id },
        data: { businessType: origType },
      });
    }

    // 5. Cross-salon ownership guard rejects access from a different salon
    expect(() =>
      assertSalonOwnership(salon!.id, "other_salon_id", "Service"),
    ).toThrowError(ForbiddenError);
  });
});
