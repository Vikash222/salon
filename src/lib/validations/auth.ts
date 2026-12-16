import { z } from "zod";

export const strongPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password must be at most 72 characters")
  .regex(/[A-Z]/, "Include at least one uppercase letter")
  .regex(/[a-z]/, "Include at least one lowercase letter")
  .regex(/[0-9]/, "Include at least one number")
  .regex(/[^A-Za-z0-9]/, "Include at least one special character");

export const loginPasswordSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Full name is required").max(80),
  email: z.string().trim().email("Enter a valid email address"),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{10,15}$/, "Enter a valid phone number with country code"),
  password: strongPasswordSchema,
});

export const otpRequestSchema = z.object({
  identifier: z.string().trim().min(5, "Enter an email or phone number"),
  channel: z.enum(["EMAIL", "SMS"]).default("EMAIL"),
  purpose: z.enum(["LOGIN", "REGISTER", "VERIFY", "RESET_PASSWORD"]).default("LOGIN"),
});

export const otpVerifySchema = z.object({
  identifier: z.string().trim().min(5, "Identifier is required"),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code"),
  name: z.string().trim().min(2).max(80).optional(),
  purpose: z.enum(["LOGIN", "REGISTER", "VERIFY"]).default("LOGIN"),
});

export const forgotPasswordRequestSchema = z.object({
  identifier: z.string().trim().min(5, "Enter your registered email or phone"),
  channel: z.enum(["EMAIL", "SMS"]).default("EMAIL"),
});

export const resetPasswordSchema = z.object({
  identifier: z.string().trim().min(5, "Identifier is required"),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code"),
  newPassword: strongPasswordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: strongPasswordSchema,
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{10,15}$/, "Enter a valid phone number")
    .optional()
    .or(z.literal("")),
  preferredStaffId: z.string().nullable().optional(),
  notes: z.string().max(400).optional(),
  marketingOptIn: z.boolean().optional(),
});
