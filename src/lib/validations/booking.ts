import { z } from "zod";

export const availabilityQuerySchema = z.object({
  serviceIds: z.array(z.string().min(1)).min(1, "Select at least one service"),
  staffId: z.string().optional(),
  segment: z.enum(["MEN", "WOMEN"]).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
});

export const createBookingSchema = z.object({
  serviceIds: z.array(z.string().min(1)).min(1, "Select at least one service"),
  staffId: z.string().min(1).optional(),
  segment: z.enum(["MEN", "WOMEN"]).optional(),
  startAtIso: z.string().datetime({ offset: true }),
  customerName: z.string().trim().min(2, "Full name is required").max(80),
  customerEmail: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  customerPhone: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{10,15}$/, "Enter a valid 10–15 digit phone number"),
  notes: z.string().trim().max(500).optional(),
  couponCode: z.string().trim().max(32).optional(),
  paymentMode: z.enum(["ONLINE_FULL", "ONLINE_ADVANCE", "PAY_AT_SALON"]),
});

export const rescheduleBookingSchema = z.object({
  startAtIso: z.string().datetime({ offset: true }),
  staffId: z.string().min(1).optional(),
});

export const cancelBookingSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

export const verifyRazorpaySchema = z.object({
  appointmentId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
});

export const reviewCreateSchema = z.object({
  appointmentId: z.string().optional(),
  serviceId: z.string().optional(),
  staffId: z.string().optional(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(10, "Share at least 10 characters").max(600),
});
