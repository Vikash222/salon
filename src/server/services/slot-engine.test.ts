import { describe, expect, it } from "vitest";
import {
  computeAvailableSlots,
  getDayOfWeekInZone,
  zonedDateTimeToUtc,
  type StaffAvailabilityInput,
} from "./slot-engine";

describe("timezone helpers", () => {
  it("converts Asia/Kolkata wall-clock time accurately to UTC", () => {
    const utc = zonedDateTimeToUtc("2026-12-20", "09:30", "Asia/Kolkata");
    expect(utc.toISOString()).toBe("2026-12-20T04:00:00.000Z");
  });

  it("computes weekday index in target timezone", () => {
    // 2026-12-20 is Sunday -> 0
    expect(getDayOfWeekInZone("2026-12-20", "Asia/Kolkata")).toBe(0);
    // 2026-12-21 is Monday -> 1
    expect(getDayOfWeekInZone("2026-12-21", "Asia/Kolkata")).toBe(1);
  });
});

describe("computeAvailableSlots", () => {
  const baseStaff: StaffAvailabilityInput = {
    staffId: "staff-1",
    staffName: "Aarav Mehta",
    staffTitle: "Creative Director",
    rating: 4.9,
    avatarUrl: null,
    schedule: { isWorking: true, startTime: "10:00", endTime: "14:00" },
    breaks: [{ startTime: "12:00", endTime: "12:30" }],
    leaves: [],
    bookedIntervals: [
      {
        // 10:30 - 11:30 IST (+10m buffer = 11:40 IST)
        startAt: zonedDateTimeToUtc("2026-12-22", "10:30", "Asia/Kolkata"),
        bufferEndAt: zonedDateTimeToUtc("2026-12-22", "11:40", "Asia/Kolkata"),
      },
    ],
  };

  it("excludes overlapping bookings, buffers, and lunch breaks", () => {
    const slots = computeAvailableSlots({
      dateStr: "2026-12-22",
      timeZone: "Asia/Kolkata",
      salonHours: { isOpen: true, open: "09:00", close: "20:00" },
      slotIntervalMin: 30,
      serviceDurationMin: 30,
      bufferAfterMin: 10,
      advanceBookingDays: 30,
      now: zonedDateTimeToUtc("2026-12-21", "09:00", "Asia/Kolkata"),
      candidates: [baseStaff],
    });

    const labels = slots.map((s) => s.label);
    // 10:00 + 30m = 10:30 (+10m buffer = 10:40) overlaps 10:30 booking -> excluded!
    expect(labels).not.toContain("10:00 AM");
    expect(labels).not.toContain("10:30 AM");
    expect(labels).not.toContain("11:00 AM");
    expect(labels).not.toContain("11:30 AM"); // overlaps buffer ending 11:40
    expect(labels).not.toContain("12:00 PM"); // lunch break 12:00-12:30
    expect(labels).toContain("12:30 PM");
    expect(labels).toContain("1:00 PM");
    expect(labels).toContain("1:30 PM");
    expect(labels).not.toContain("2:00 PM");
  });

  it("returns no slots when staff is on leave or salon is closed", () => {
    const onLeave: StaffAvailabilityInput = {
      ...baseStaff,
      leaves: [
        {
          startDate: zonedDateTimeToUtc("2026-12-22", "00:00", "Asia/Kolkata"),
          endDate: zonedDateTimeToUtc("2026-12-22", "23:59", "Asia/Kolkata"),
        },
      ],
    };

    const leaveSlots = computeAvailableSlots({
      dateStr: "2026-12-22",
      timeZone: "Asia/Kolkata",
      salonHours: { isOpen: true, open: "09:00", close: "20:00" },
      slotIntervalMin: 30,
      serviceDurationMin: 30,
      bufferAfterMin: 10,
      advanceBookingDays: 30,
      now: zonedDateTimeToUtc("2026-12-21", "09:00", "Asia/Kolkata"),
      candidates: [onLeave],
    });
    expect(leaveSlots).toHaveLength(0);

    const closedSlots = computeAvailableSlots({
      dateStr: "2026-12-22",
      timeZone: "Asia/Kolkata",
      salonHours: { isOpen: false, open: "09:00", close: "20:00" },
      slotIntervalMin: 30,
      serviceDurationMin: 30,
      bufferAfterMin: 10,
      advanceBookingDays: 30,
      now: zonedDateTimeToUtc("2026-12-21", "09:00", "Asia/Kolkata"),
      candidates: [baseStaff],
    });
    expect(closedSlots).toHaveLength(0);
  });

  it("aggregates any-available-staff slots across multiple staff members", () => {
    const staffTwo: StaffAvailabilityInput = {
      ...baseStaff,
      staffId: "staff-2",
      staffName: "Kabir Malhotra",
      rating: 4.8,
      bookedIntervals: [],
    };

    const slots = computeAvailableSlots({
      dateStr: "2026-12-22",
      timeZone: "Asia/Kolkata",
      salonHours: { isOpen: true, open: "09:00", close: "20:00" },
      slotIntervalMin: 30,
      serviceDurationMin: 30,
      bufferAfterMin: 10,
      advanceBookingDays: 30,
      now: zonedDateTimeToUtc("2026-12-21", "09:00", "Asia/Kolkata"),
      candidates: [baseStaff, staffTwo],
    });

    const tenAm = slots.find((s) => s.label === "10:00 AM");
    expect(tenAm).toBeDefined();
    expect(tenAm?.availableStaffIds).toEqual(["staff-2"]);
    expect(tenAm?.recommendedStaffId).toBe("staff-2");
  });
});
