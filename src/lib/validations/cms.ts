import { z } from "zod";

export const cmsPageUpdateSchema = z.object({
  slug: z.enum(["home", "about", "faq", "privacy", "terms"]),
  title: z.string().trim().min(2).max(120),
  seoTitle: z.string().trim().max(120).optional(),
  seoDescription: z.string().trim().max(300).optional(),
  content: z.record(z.string(), z.unknown()),
  isPublished: z.boolean().default(true),
});

export const cmsSectionUpdateSchema = z.object({
  pageSlug: z.string().min(1),
  key: z.string().min(1),
  segment: z.enum(["MEN", "WOMEN"]).nullable().optional(),
  title: z.string().trim().max(200).optional(),
  subtitle: z.string().trim().max(500).optional(),
  badge: z.string().trim().max(80).optional(),
  ctaText: z.string().trim().max(60).optional(),
  ctaHref: z.string().trim().max(200).optional(),
  imageUrl: z.string().trim().max(500).optional(),
  data: z.record(z.string(), z.unknown()).optional(),
  isActive: z.boolean().default(true),
});

export const salonSettingsUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  tagline: z.string().trim().max(160).optional(),
  description: z.string().trim().max(1000).optional(),
  email: z.string().trim().email(),
  phone: z.string().trim().min(6).max(30),
  whatsapp: z.string().trim().max(30).optional(),
  addressLine1: z.string().trim().min(3).max(160),
  addressLine2: z.string().trim().max(160).optional(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  postalCode: z.string().trim().min(3).max(20),
  googleMapsUrl: z.string().trim().max(500).optional(),
  timezone: z.string().trim().min(3).max(60),
  slotIntervalMin: z.coerce.number().int().min(5).max(60),
  bookingBufferMin: z.coerce.number().int().min(0).max(60),
  advanceBookingDays: z.coerce.number().int().min(1).max(180),
  minCancelHours: z.coerce.number().int().min(0).max(72),
  allowAdvancePayment: z.boolean(),
  advancePaymentPercent: z.coerce.number().int().min(10).max(90),
  allowPayAtSalon: z.boolean(),
  logoUrl: z.string().trim().optional(),
  primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  businessHours: z.record(
    z.string(),
    z.object({
      isOpen: z.boolean(),
      open: z.string().regex(/^\d{2}:\d{2}$/),
      close: z.string().regex(/^\d{2}:\d{2}$/),
    }),
  ),
  socialLinks: z
    .object({
      instagram: z.string().optional(),
      facebook: z.string().optional(),
      youtube: z.string().optional(),
      whatsapp: z.string().optional(),
    })
    .optional(),
});
