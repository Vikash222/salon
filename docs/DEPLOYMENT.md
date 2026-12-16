# Deployment Guide — Atelier Luxe Salon Booking PWA

## 1. Infrastructure Prerequisites

1. **Managed PostgreSQL 15+ / 16+** (Neon, Supabase, RDS, or Railway) with `btree_gist` extension support (included in standard PostgreSQL installations).
2. **Vercel Project** (Next.js 16 App Router + Node.js runtime).
3. **Razorpay Account** (Live or Test API Key ID, Secret, and Webhook Secret).
4. **Cloudinary Account** (Cloud Name, API Key, API Secret) for cloud media uploads.
5. **VAPID Keys** for Web Push (`npx web-push generate-vapid-keys`).
6. **SMTP / SMS Webhook** (optional, for email & SMS OTP/booking notifications).

## 2. Environment Variables (Vercel Project Settings)

Configure every variable defined in `.env.example`:

- `DATABASE_URL` — Pooled or direct PostgreSQL connection string (`?sslmode=require` in production).
- `NEXT_PUBLIC_APP_URL` — Production canonical URL (e.g., `https://atelierluxe.salon`).
- `AUTH_SECRET` — Strong 32+ byte random string.
- `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.
- `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (and optional `SMS_WEBHOOK_URL`, `SMS_WEBHOOK_TOKEN`).

> Never expose `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `CLOUDINARY_API_SECRET`, `AUTH_SECRET`, or `VAPID_PRIVATE_KEY` with a `NEXT_PUBLIC_` prefix.

## 3. Database Migration & Initial Seed

Run against your production database before serving traffic:

```bash
npx prisma migrate deploy
npx prisma db seed
```

> Immediately log into `/admin/login` using the seeded founder account and rotate the default password in production.

## 4. Razorpay Webhook Setup

In **Razorpay Dashboard -> Settings -> Webhooks**:
1. Set Webhook URL to `https://<your-domain>/api/webhooks/razorpay`.
2. Set Secret equal to `RAZORPAY_WEBHOOK_SECRET`.
3. Subscribe to `payment.captured` and `payment.failed`.

## 5. Build & Verification

```bash
npm ci
npx prisma generate
npm run lint
npm test
npm run build
```

Deploy to Vercel (`vercel --prod`) or connect the Git repository for automated CI/CD builds.
