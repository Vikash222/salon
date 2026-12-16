import { z } from "zod";

export const genderSegmentSchema = z.enum(["MEN", "WOMEN"]);
export const salonBusinessTypeSchema = z.enum(["MEN_ONLY", "WOMEN_ONLY", "UNISEX"]);

export const categoryUpsertSchema = z.object({
  id: z.string().optional(),
  segment: genderSegmentSchema.default("WOMEN"),
  name: z.string().trim().min(2).max(60),
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  description: z.string().trim().max(300).optional(),
  imageUrl: z.string().trim().optional(),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

export const serviceUpsertSchema = z.object({
  id: z.string().optional(),
  segment: genderSegmentSchema.default("WOMEN"),
  categoryId: z.string().min(1),
  name: z.string().trim().min(2).max(100),
  slug: z.string().trim().min(2).max(120).regex(/^[a-z0-9-]+$/),
  shortDesc: z.string().trim().max(180).optional(),
  description: z.string().trim().min(3, "Description must be at least 3 characters").max(2000),
  durationMin: z.coerce.number().int().min(10).max(480),
  bufferAfterMin: z.coerce.number().int().min(0).max(120).default(0),
  priceInr: z.coerce.number().positive("Price must be greater than 0"),
  discountPriceInr: z.coerce.number().positive().nullable().optional(),
  imageUrl: z.string().trim().optional(),
  isFeatured: z.boolean().default(false),
  isPopular: z.boolean().default(false),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).default(0),
});

export const staffScheduleItemSchema = z.object({
  dayOfWeek: z.coerce.number().int().min(0).max(6),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  isWorking: z.boolean(),
});

export const staffUpsertSchema = z.object({
  id: z.string().optional(),
  segment: genderSegmentSchema.default("WOMEN"),
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(2).max(80),
  specialty: z.string().trim().max(120).optional(),
  bio: z.string().trim().max(500).optional(),
  avatarUrl: z.string().trim().optional(),
  phone: z.string().trim().max(20).optional(),
  email: z.string().trim().email().optional().or(z.literal("")),
  experienceYears: z.coerce.number().int().min(0).max(60).default(1),
  isActive: z.boolean().default(true),
  serviceIds: z.array(z.string()).default([]),
  schedules: z.array(staffScheduleItemSchema).optional(),
});

export const staffBreakSchema = z.object({
  staffId: z.string().min(1),
  dayOfWeek: z.coerce.number().int().min(0).max(6).nullable().optional(),
  label: z.string().trim().min(2).max(60),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
});

export const staffLeaveSchema = z.object({
  staffId: z.string().min(1),
  startDate: z.string().datetime({ offset: true }),
  endDate: z.string().datetime({ offset: true }),
  reason: z.string().trim().max(200).optional(),
  isFullDay: z.boolean().default(true),
});

export const couponUpsertSchema = z.object({
  id: z.string().optional(),
  segment: genderSegmentSchema.default("WOMEN"),
  code: z.string().trim().min(3).max(32).toUpperCase(),
  title: z.string().trim().min(2).max(80),
  description: z.string().trim().max(250).optional(),
  discountType: z.enum(["PERCENT", "FLAT"]),
  discountValue: z.coerce.number().int().positive(),
  minOrderInr: z.coerce.number().min(0).default(0),
  maxDiscountInr: z.coerce.number().positive().nullable().optional(),
  usageLimit: z.coerce.number().int().positive().nullable().optional(),
  isActive: z.boolean().default(true),
});

export const adminAppointmentActionSchema = z.object({
  status: z.enum([
    "PENDING_PAYMENT",
    "CONFIRMED",
    "CHECKED_IN",
    "COMPLETED",
    "CANCELLED",
    "NO_SHOW",
  ]).optional(),
  staffId: z.string().min(1).optional(),
  startAtIso: z.string().datetime({ offset: true }).optional(),
  cancellationReason: z.string().trim().max(300).optional(),
  markPaidAtSalon: z.boolean().optional(),
  paidMethod: z.enum(["SALON_CASH", "SALON_UPI"]).optional(),
});

export const refundCreateSchema = z.object({
  paymentId: z.string().min(1),
  amountInr: z.coerce.number().positive().optional(),
  reason: z.string().trim().min(3).max(300),
});

export const businessExperienceUpdateSchema = z.object({
  businessType: salonBusinessTypeSchema,
  experiences: z
    .array(
      z.object({
        segment: genderSegmentSchema,
        title: z.string().trim().min(2).max(40),
        subtitle: z.string().trim().min(2).max(120),
        description: z.string().trim().max(300).nullable().optional(),
        imageUrl: z.string().trim().max(500).nullable().optional(),
        isEnabled: z.boolean(),
      }),
    )
    .min(1)
    .max(2),
});
