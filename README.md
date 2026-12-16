# Atelier Luxe Salon — Full-Stack Slot Booking PWA

A production-ready, mobile-first **Salon Appointment Booking Platform & PWA** built with Next.js 16 App Router, TypeScript, Tailwind CSS v4, shadcn/ui, PostgreSQL, Prisma 7, Razorpay, Cloudinary, and Serwist.

## Core Capabilities

- **Mobile-First Customer PWA:** App-like bottom navigation, 7-step booking flow, real-time slot availability, offline fallback (`/ ~offline`), Web App Manifest, Serwist service worker (`/serwist/sw.js`), and VAPID Web Push notifications.
- **Transactional Slot Engine:** Respects salon hours, staff schedules, recurring breaks, staff leaves/holidays, service durations, booking buffers, and salon timezone (`Asia/Kolkata`). Prevents double booking using `Serializable` transactions, row-level `FOR UPDATE` locks, and PostgreSQL `btree_gist` exclusion constraints.
- **Razorpay Integration:** Server-side order creation, HMAC-SHA256 checkout signature verification, idempotent webhook processing (`/api/webhooks/razorpay`), optional advance or pay-at-salon modes, and admin-initiated refunds.
- **Protected Admin Console & CMS:** Role-based access control (`SUPER_ADMIN`, `SALON_MANAGER`, `RECEPTIONIST`), Daily/Weekly/Monthly booking calendar, bookings manager, services & categories CRUD, staff schedule/breaks/leave management, coupons, reviews moderation, media library (Cloudinary + local fallback), dynamic CMS pages/sections, settings, notifications, and audit logs.

## Local Setup

1. Ensure PostgreSQL 16 is running and database `salon_booking` exists.
2. Copy `.env.example` to `.env` and fill required credentials (`DATABASE_URL`, `AUTH_SECRET`, and optional Razorpay / Cloudinary / SMTP keys).
3. Install, migrate, and seed:

```bash
npm install
npx prisma migrate dev
npx prisma db seed
npm run dev
```

## Seeded Local Accounts

- **Super Admin (`/admin/login`):** `admin@atelierluxe.salon` / `Admin@123456`
- **Receptionist (`/admin/login`):** `desk@atelierluxe.salon` / `Staff@123456`
- **Customer (`/login`):** `ananya@example.com` / `Customer@123456`

## Documentation

- [API Reference](docs/API.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
