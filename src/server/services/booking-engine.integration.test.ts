import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { PaymentMode } from "@/generated/prisma/client";
import { ConflictError } from "@/lib/errors";
import { prisma } from "@/server/db/prisma";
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
});
