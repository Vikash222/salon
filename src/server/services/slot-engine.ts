export interface SalonDayHours {
  isOpen: boolean;
  open: string;
  close: string;
}

export function parseBusinessHours(raw: unknown): Record<string, SalonDayHours> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as Record<string, SalonDayHours>;
}

export interface StaffAvailabilityInput {
  staffId: string;
  staffName: string;
  staffTitle: string;
  rating: number;
  avatarUrl: string | null;
  schedule: {
    isWorking: boolean;
    startTime: string;
    endTime: string;
  } | null;
  breaks: Array<{ startTime: string; endTime: string }>;
  leaves: Array<{ startDate: Date; endDate: Date }>;
  bookedIntervals: Array<{ startAt: Date; bufferEndAt: Date }>;
}

export interface ComputedSlot {
  startAtIso: string;
  endAtIso: string;
  label: string;
  availableStaffIds: string[];
  recommendedStaffId: string;
}

export interface ComputeSlotsParams {
  dateStr: string;
  timeZone: string;
  salonHours: SalonDayHours | undefined;
  slotIntervalMin: number;
  serviceDurationMin: number;
  bufferAfterMin: number;
  advanceBookingDays: number;
  now?: Date;
  candidates: StaffAvailabilityInput[];
}

function parseDateParts(dateStr: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateStr.split("-").map(Number);
  return { year: y, month: m, day: d };
}

function parseTimeParts(timeHHMM: string): { hour: number; minute: number } {
  const [hh, mm] = timeHHMM.split(":").map(Number);
  return { hour: hh, minute: mm };
}

function getZonedDateTimeParts(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(date);
  const lookup = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return {
    year: Number(lookup.year),
    month: Number(lookup.month),
    day: Number(lookup.day),
    hour: Number(lookup.hour),
    minute: Number(lookup.minute),
    second: Number(lookup.second),
  };
}

export function zonedDateTimeToUtc(dateStr: string, timeHHMM: string, timeZone: string): Date {
  const { year, month, day } = parseDateParts(dateStr);
  const { hour, minute } = parseTimeParts(timeHHMM);
  const targetMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);

  let guess = new Date(targetMs);
  for (let i = 0; i < 2; i++) {
    const zp = getZonedDateTimeParts(guess, timeZone);
    const zonedMs = Date.UTC(zp.year, zp.month - 1, zp.day, zp.hour, zp.minute, zp.second, 0);
    const diff = zonedMs - targetMs;
    if (diff === 0) break;
    guess = new Date(guess.getTime() - diff);
  }
  return guess;
}

export function getDayOfWeekInZone(dateStr: string, timeZone: string): number {
  const noonUtc = zonedDateTimeToUtc(dateStr, "12:00", timeZone);
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
  }).format(noonUtc);
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return map[weekday] ?? 0;
}

export function formatSlotLabel(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function computeAvailableSlots(params: ComputeSlotsParams): ComputedSlot[] {
  const {
    dateStr,
    timeZone,
    salonHours,
    slotIntervalMin,
    serviceDurationMin,
    bufferAfterMin,
    advanceBookingDays,
    now = new Date(),
    candidates,
  } = params;

  if (!salonHours || !salonHours.isOpen || serviceDurationMin <= 0 || slotIntervalMin <= 0) {
    return [];
  }

  const salonOpenUtc = zonedDateTimeToUtc(dateStr, salonHours.open, timeZone);
  const salonCloseUtc = zonedDateTimeToUtc(dateStr, salonHours.close, timeZone);
  if (salonCloseUtc.getTime() <= salonOpenUtc.getTime()) return [];

  const maxDate = new Date(now.getTime() + advanceBookingDays * 24 * 60 * 60 * 1000);
  if (salonOpenUtc.getTime() > maxDate.getTime()) return [];

  const minLeadTimeMs = now.getTime() + 15 * 60 * 1000;
  const durationMs = serviceDurationMin * 60 * 1000;
  const bufferMs = bufferAfterMin * 60 * 1000;
  const stepMs = slotIntervalMin * 60 * 1000;

  const slotMap = new Map<
    number,
    {
      startMs: number;
      endMs: number;
      staffMatches: Array<{ staffId: string; rating: number; load: number }>;
    }
  >();

  for (const staff of candidates) {
    if (!staff.schedule || !staff.schedule.isWorking) continue;

    const staffStartMs = zonedDateTimeToUtc(dateStr, staff.schedule.startTime, timeZone).getTime();
    const staffEndMs = zonedDateTimeToUtc(dateStr, staff.schedule.endTime, timeZone).getTime();

    const windowStart = Math.max(salonOpenUtc.getTime(), staffStartMs);
    const windowEnd = Math.min(salonCloseUtc.getTime(), staffEndMs);
    if (windowEnd - windowStart < durationMs) continue;

    const breakRanges = staff.breaks.map((b) => ({
      start: zonedDateTimeToUtc(dateStr, b.startTime, timeZone).getTime(),
      end: zonedDateTimeToUtc(dateStr, b.endTime, timeZone).getTime(),
    }));

    const leaveRanges = staff.leaves.map((l) => ({
      start: l.startDate.getTime(),
      end: l.endDate.getTime(),
    }));

    const bookedRanges = staff.bookedIntervals.map((b) => ({
      start: b.startAt.getTime(),
      end: b.bufferEndAt.getTime(),
    }));

    for (let cursor = windowStart; cursor + durationMs <= windowEnd; cursor += stepMs) {
      if (cursor < minLeadTimeMs) continue;

      const slotEnd = cursor + durationMs;
      const slotBufferEnd = slotEnd + bufferMs;

      const hitsBreak = breakRanges.some((br) => intervalsOverlap(cursor, slotEnd, br.start, br.end));
      if (hitsBreak) continue;

      const hitsLeave = leaveRanges.some((lv) =>
        intervalsOverlap(cursor, slotBufferEnd, lv.start, lv.end),
      );
      if (hitsLeave) continue;

      const hitsBooking = bookedRanges.some((bk) =>
        intervalsOverlap(cursor, slotBufferEnd, bk.start, bk.end),
      );
      if (hitsBooking) continue;

      const existing = slotMap.get(cursor) ?? {
        startMs: cursor,
        endMs: slotEnd,
        staffMatches: [],
      };
      existing.staffMatches.push({
        staffId: staff.staffId,
        rating: staff.rating,
        load: bookedRanges.length,
      });
      slotMap.set(cursor, existing);
    }
  }

  return [...slotMap.values()]
    .sort((a, b) => a.startMs - b.startMs)
    .map((entry) => {
      const ranked = [...entry.staffMatches].sort(
        (a, b) => a.load - b.load || b.rating - a.rating,
      );
      const startDate = new Date(entry.startMs);
      return {
        startAtIso: startDate.toISOString(),
        endAtIso: new Date(entry.endMs).toISOString(),
        label: formatSlotLabel(startDate, timeZone),
        availableStaffIds: ranked.map((m) => m.staffId),
        recommendedStaffId: ranked[0].staffId,
      };
    });
}
