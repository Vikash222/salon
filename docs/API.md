# Atelier Luxe Salon — API Reference

All endpoints live under `/api/**` and return structured JSON. Errors follow:

```json
{
  "error": {
    "code": "CONFLICT | VALIDATION_ERROR | UNAUTHORIZED | FORBIDDEN | NOT_FOUND | RATE_LIMITED | SERVICE_UNAVAILABLE | INTERNAL_ERROR",
    "message": "Human-readable error description",
    "details": []
  }
}
```

## Health & Public Endpoints

- `GET /api/health` — Checks PostgreSQL readiness (`{ ok: true, database: "connected" }`).
- `GET /api/availability?serviceIds=<id1,id2>&date=YYYY-MM-DD&staffId=<optional>&excludeAppointmentId=<optional>`
  Computes real-time bookable start timestamps in the salon's IANA timezone after evaluating salon hours, staff schedules, breaks, leaves, buffer minutes, and non-expired bookings.
- `POST /api/coupons/validate` — Body: `{ code, subtotalPaise }`. Validates active coupon windows, minimum spend, usage limits, and returns `{ code, title, discountPaise }`.

## Authentication & Profile

- `POST /api/auth/register` — Body: `{ name, email, phone, password }`. Creates `CUSTOMER` user + `CustomerProfile` and sets HTTP-only `salon_session` cookie.
- `POST /api/auth/login?scope=admin` — Body: `{ email, password }`. Password login with DB-backed brute-force lockout timer (`5` wrong attempts -> temporary lock returning HTTP `429` + `retryAfterSec`).
- `POST /api/auth/logout` — Revokes DB session and deletes cookie.
- `GET /api/auth/me` — Returns current session user and `CustomerProfile`.
- `PATCH /api/auth/me` — Updates authenticated customer name, phone, preferred stylist, and notes.
- `POST /api/auth/forgot-password` — Body: `{ identifier, channel }`. Issues password reset OTP with `60s` DB-backed cooldown timer (`429 RATE_LIMITED` if repeated early).
- `POST /api/auth/reset-password` — Body: `{ identifier, code, newPassword }`. Verifies reset code, updates password hash, unlocks account, and revokes all existing sessions.
- `POST /api/auth/change-password` — Body: `{ currentPassword, newPassword }`. Authenticated password change (customer & admin); revokes all other active device sessions.
- `GET / DELETE /api/auth/sessions` — Lists active device sessions or revokes specific/other sessions.
- `POST /api/auth/otp/request` — Body: `{ identifier, channel: "EMAIL" | "SMS", purpose }`. Issues rate-limited 6-digit OTP stored hashed in `otp_verifications`.
- `POST /api/auth/otp/verify` — Body: `{ identifier, code, purpose, name? }`. Verifies OTP and creates a session.

## Bookings, Favorites, Reviews & Notifications

- `GET /api/bookings` — Authenticated customer's bookings with staff, services, and payments.
- `POST /api/bookings` — Body: `{ serviceIds, staffId?, startAtIso, customerName, customerEmail?, customerPhone, notes?, couponCode?, paymentMode }`.
  Executes inside a `Serializable` PostgreSQL transaction with `FOR UPDATE` row locking on candidate staff plus a database-level `btree_gist` exclusion constraint. Returns `{ appointmentId, bookingCode, requiresPayment, razorpayOrder? }`.
- `GET /api/bookings/[id]/ics` — Downloads an iCalendar `.ics` file for the appointment.
- `POST /api/bookings/[id]/cancel` — Cancels appointment (enforces `minCancelHours` for customers) and dispatches notifications.
- `POST /api/bookings/[id]/reschedule` — Body: `{ startAtIso, staffId? }`. Atomically validates new slot and moves appointment.
- `GET /api/favorites` / `POST /api/favorites` — Lists or toggles favorite service (`{ serviceId }`).
- `POST /api/reviews` — Creates review; automatically sets `isVerified: true` for completed customer appointments.
- `GET /api/notifications` / `PATCH /api/notifications` — Fetches in-app notifications or marks read.
- `POST /api/push/subscribe` / `DELETE /api/push/subscribe` — Persists or removes Web Push VAPID subscriptions.

## Razorpay Payments & Webhooks

- `POST /api/payments/razorpay/order` — Creates a backend Razorpay order (`razorpay.orders.create`).
- `POST /api/payments/razorpay/verify` — Body: `{ appointmentId, razorpayOrderId, razorpayPaymentId, razorpaySignature }`. Verifies HMAC-SHA256 signature with `timingSafeEqual` before confirming appointment and capturing payment.
- `POST /api/payments/razorpay/fail` — Releases pending payment lock on failed/dismissed checkout.
- `POST /api/webhooks/razorpay` — Verifies `x-razorpay-signature` over raw request body using `RAZORPAY_WEBHOOK_SECRET` and deduplicates events idempotently via `payment_webhook_events.event_id`.

## Admin Endpoints (RBAC Protected)

Every `/api/admin/**` route calls `requireApiAdmin(permissionKey)`:
- `GET /api/admin/appointments` (`bookings:manage`)
- `PATCH /api/admin/appointments/[id]` (`bookings:manage`) — Update status, reassign staff, reschedule, or collect Pay-at-Salon balance.
- `GET / POST / DELETE /api/admin/services` (`services:manage`)
- `GET / POST / DELETE /api/admin/categories` (`services:manage`)
- `GET / POST / DELETE /api/admin/staff` (`staff:manage`)
- `POST / DELETE /api/admin/staff/breaks` (`staff:manage`)
- `POST / DELETE /api/admin/staff/leaves` (`staff:manage`)
- `POST /api/admin/payments/refund` (`payments:manage`) — Processes Razorpay API or desk refunds and records `Refund`.
- `GET / POST / DELETE /api/admin/coupons` (`coupons:manage`)
- `GET / PATCH / DELETE /api/admin/reviews` (`reviews:manage`)
- `GET / PUT /api/admin/cms` (`cms:manage`)
- `GET / POST / DELETE /api/admin/media` & `POST /api/admin/media/sign` (`cms:manage`) — Supports direct Cloudinary upload, local fallback served via `GET /api/media/local/[filename]`, and external `https://` URL registration.
- `GET / PUT /api/admin/settings` (`settings:manage`)
- `GET / PUT / POST /api/admin/integrations` (`settings:manage`) — Manages AES-256-GCM encrypted Razorpay, SMTP email, and Cloudinary credentials (returns masked status only, never raw secrets) and tests Razorpay / SMTP connections.
- `GET / POST /api/admin/notifications` (`bookings:manage`) — View dispatch log or send manual appointment reminder.
- `GET / POST / PATCH /api/admin/users` (`users:manage`)
