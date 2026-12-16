-- CreateEnum
CREATE TYPE "SalonBusinessType" AS ENUM ('MEN_ONLY', 'WOMEN_ONLY', 'UNISEX');

-- CreateEnum
CREATE TYPE "GenderSegment" AS ENUM ('MEN', 'WOMEN');

-- DropForeignKey
ALTER TABLE "cms_sections" DROP CONSTRAINT "cms_sections_page_slug_fkey";

-- DropIndex
DROP INDEX "appointments_booking_code_key";
DROP INDEX "cms_pages_slug_key";
DROP INDEX "cms_sections_page_slug_is_active_sort_order_idx";
DROP INDEX "cms_sections_page_slug_key_key";
DROP INDEX "coupons_code_key";
DROP INDEX "coupons_salon_id_is_active_idx";
DROP INDEX "media_folder_created_at_idx";
DROP INDEX "media_public_id_key";
DROP INDEX "service_categories_salon_id_is_active_sort_order_idx";
DROP INDEX "service_categories_slug_key";
DROP INDEX "services_slug_key";
DROP INDEX "settings_key_key";
DROP INDEX "staff_salon_id_is_active_sort_order_idx";
DROP INDEX "staff_slug_key";

-- AlterTable: salons
ALTER TABLE "salons"
  ADD COLUMN "business_type" "SalonBusinessType" NOT NULL DEFAULT 'UNISEX',
  ADD COLUMN "custom_domain" TEXT,
  ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable: gender_experiences
CREATE TABLE "gender_experiences" (
    "id" TEXT NOT NULL,
    "salon_id" TEXT NOT NULL,
    "segment" "GenderSegment" NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT NOT NULL,
    "description" TEXT,
    "image_url" TEXT,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "gender_experiences_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "gender_experiences_salon_id_is_enabled_sort_order_idx" ON "gender_experiences"("salon_id", "is_enabled", "sort_order");
CREATE UNIQUE INDEX "gender_experiences_salon_id_segment_key" ON "gender_experiences"("salon_id", "segment");

ALTER TABLE "gender_experiences"
  ADD CONSTRAINT "gender_experiences_salon_id_fkey"
  FOREIGN KEY ("salon_id") REFERENCES "salons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Populate default MEN and WOMEN gender_experiences for every existing salon before adding FK constraints
INSERT INTO "gender_experiences" ("id", "salon_id", "segment", "title", "subtitle", "description", "image_url", "is_enabled", "sort_order", "updated_at")
SELECT
  'gexp_men_' || s."id",
  s."id",
  'MEN'::"GenderSegment",
  'MEN',
  'Haircut, Beard, Grooming & More',
  'Precision cuts, hot-towel beard sculpting, detox skin care, and scalp reset rituals.',
  '/images/salon/gender-men.png',
  true,
  1,
  NOW()
FROM "salons" s
ON CONFLICT ("salon_id", "segment") DO NOTHING;

INSERT INTO "gender_experiences" ("id", "salon_id", "segment", "title", "subtitle", "description", "image_url", "is_enabled", "sort_order", "updated_at")
SELECT
  'gexp_women_' || s."id",
  s."id",
  'WOMEN'::"GenderSegment",
  'WOMEN',
  'Hair, Beauty, Makeup & More',
  'Editorial hair artistry, botanical facials, BIAB nail craft, and calm luxury rituals.',
  '/images/salon/gender-women.png',
  true,
  2,
  NOW()
FROM "salons" s
ON CONFLICT ("salon_id", "segment") DO NOTHING;

-- Add nullable salon_id columns first so existing rows can be backfilled safely
ALTER TABLE "admin_users" ADD COLUMN "salon_id" TEXT;
ALTER TABLE "cms_pages" ADD COLUMN "salon_id" TEXT;
ALTER TABLE "cms_sections" ADD COLUMN "salon_id" TEXT, ADD COLUMN "segment" "GenderSegment";
ALTER TABLE "media" ADD COLUMN "salon_id" TEXT;
ALTER TABLE "settings" ADD COLUMN "salon_id" TEXT;
ALTER TABLE "audit_logs" ADD COLUMN "salon_id" TEXT;
ALTER TABLE "notifications" ADD COLUMN "salon_id" TEXT;

-- Backfill salon_id from default salon ('main' or first existing salon)
UPDATE "admin_users"
SET "salon_id" = COALESCE(
  (SELECT "id" FROM "salons" WHERE "slug" = 'main' LIMIT 1),
  (SELECT "id" FROM "salons" ORDER BY "created_at" ASC LIMIT 1)
)
WHERE "salon_id" IS NULL;

UPDATE "cms_pages"
SET "salon_id" = COALESCE(
  (SELECT "id" FROM "salons" WHERE "slug" = 'main' LIMIT 1),
  (SELECT "id" FROM "salons" ORDER BY "created_at" ASC LIMIT 1)
)
WHERE "salon_id" IS NULL;

UPDATE "cms_sections"
SET "salon_id" = COALESCE(
  (SELECT "id" FROM "salons" WHERE "slug" = 'main' LIMIT 1),
  (SELECT "id" FROM "salons" ORDER BY "created_at" ASC LIMIT 1)
)
WHERE "salon_id" IS NULL;

UPDATE "media"
SET "salon_id" = COALESCE(
  (SELECT "id" FROM "salons" WHERE "slug" = 'main' LIMIT 1),
  (SELECT "id" FROM "salons" ORDER BY "created_at" ASC LIMIT 1)
)
WHERE "salon_id" IS NULL;

UPDATE "settings"
SET "salon_id" = COALESCE(
  (SELECT "id" FROM "salons" WHERE "slug" = 'main' LIMIT 1),
  (SELECT "id" FROM "salons" ORDER BY "created_at" ASC LIMIT 1)
)
WHERE "salon_id" IS NULL;

UPDATE "audit_logs"
SET "salon_id" = COALESCE(
  (SELECT "id" FROM "salons" WHERE "slug" = 'main' LIMIT 1),
  (SELECT "id" FROM "salons" ORDER BY "created_at" ASC LIMIT 1)
)
WHERE "salon_id" IS NULL;

UPDATE "notifications" n
SET "salon_id" = COALESCE(
  (SELECT a."salon_id" FROM "appointments" a WHERE a."id" = n."appointment_id" LIMIT 1),
  (SELECT "id" FROM "salons" WHERE "slug" = 'main' LIMIT 1),
  (SELECT "id" FROM "salons" ORDER BY "created_at" ASC LIMIT 1)
)
WHERE "salon_id" IS NULL;

-- Enforce NOT NULL after backfill
ALTER TABLE "admin_users" ALTER COLUMN "salon_id" SET NOT NULL;
ALTER TABLE "cms_pages" ALTER COLUMN "salon_id" SET NOT NULL;
ALTER TABLE "cms_sections" ALTER COLUMN "salon_id" SET NOT NULL;
ALTER TABLE "media" ALTER COLUMN "salon_id" SET NOT NULL;
ALTER TABLE "settings" ALTER COLUMN "salon_id" SET NOT NULL;

-- Add segment columns with safe default for existing rows
ALTER TABLE "service_categories" ADD COLUMN "segment" "GenderSegment" NOT NULL DEFAULT 'WOMEN';
ALTER TABLE "services" ADD COLUMN "segment" "GenderSegment" NOT NULL DEFAULT 'WOMEN';
ALTER TABLE "staff" ADD COLUMN "segment" "GenderSegment" NOT NULL DEFAULT 'WOMEN';
ALTER TABLE "coupons" ADD COLUMN "segment" "GenderSegment" NOT NULL DEFAULT 'WOMEN';
ALTER TABLE "appointments" ADD COLUMN "segment" "GenderSegment" NOT NULL DEFAULT 'WOMEN';

-- CreateIndex
CREATE INDEX "admin_users_salon_id_idx" ON "admin_users"("salon_id");
CREATE INDEX "appointments_salon_id_segment_status_start_at_idx" ON "appointments"("salon_id", "segment", "status", "start_at");
CREATE UNIQUE INDEX "appointments_salon_id_booking_code_key" ON "appointments"("salon_id", "booking_code");
CREATE INDEX "audit_logs_salon_id_entity_type_entity_id_idx" ON "audit_logs"("salon_id", "entity_type", "entity_id");
CREATE INDEX "audit_logs_salon_id_created_at_idx" ON "audit_logs"("salon_id", "created_at");
CREATE UNIQUE INDEX "cms_pages_salon_id_slug_key" ON "cms_pages"("salon_id", "slug");
CREATE INDEX "cms_sections_salon_id_page_slug_segment_is_active_sort_orde_idx" ON "cms_sections"("salon_id", "page_slug", "segment", "is_active", "sort_order");
CREATE UNIQUE INDEX "cms_sections_salon_id_page_slug_key_key" ON "cms_sections"("salon_id", "page_slug", "key");
CREATE INDEX "coupons_salon_id_segment_is_active_idx" ON "coupons"("salon_id", "segment", "is_active");
CREATE UNIQUE INDEX "coupons_salon_id_code_key" ON "coupons"("salon_id", "code");
CREATE INDEX "media_salon_id_folder_created_at_idx" ON "media"("salon_id", "folder", "created_at");
CREATE UNIQUE INDEX "media_salon_id_public_id_key" ON "media"("salon_id", "public_id");
CREATE INDEX "notifications_salon_id_created_at_idx" ON "notifications"("salon_id", "created_at");
CREATE UNIQUE INDEX "salons_custom_domain_key" ON "salons"("custom_domain");
CREATE INDEX "service_categories_salon_id_segment_is_active_sort_order_idx" ON "service_categories"("salon_id", "segment", "is_active", "sort_order");
CREATE UNIQUE INDEX "service_categories_salon_id_slug_key" ON "service_categories"("salon_id", "slug");
CREATE INDEX "services_salon_id_segment_category_id_is_active_idx" ON "services"("salon_id", "segment", "category_id", "is_active");
CREATE UNIQUE INDEX "services_salon_id_slug_key" ON "services"("salon_id", "slug");
CREATE UNIQUE INDEX "settings_salon_id_key_key" ON "settings"("salon_id", "key");
CREATE INDEX "staff_salon_id_segment_is_active_sort_order_idx" ON "staff"("salon_id", "segment", "is_active", "sort_order");
CREATE UNIQUE INDEX "staff_salon_id_slug_key" ON "staff"("salon_id", "slug");

-- AddForeignKey
ALTER TABLE "admin_users" ADD CONSTRAINT "admin_users_salon_id_fkey" FOREIGN KEY ("salon_id") REFERENCES "salons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "service_categories" ADD CONSTRAINT "service_categories_salon_id_segment_fkey" FOREIGN KEY ("salon_id", "segment") REFERENCES "gender_experiences"("salon_id", "segment") ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "services" ADD CONSTRAINT "services_salon_id_segment_fkey" FOREIGN KEY ("salon_id", "segment") REFERENCES "gender_experiences"("salon_id", "segment") ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "staff" ADD CONSTRAINT "staff_salon_id_segment_fkey" FOREIGN KEY ("salon_id", "segment") REFERENCES "gender_experiences"("salon_id", "segment") ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_salon_id_segment_fkey" FOREIGN KEY ("salon_id", "segment") REFERENCES "gender_experiences"("salon_id", "segment") ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_salon_id_segment_fkey" FOREIGN KEY ("salon_id", "segment") REFERENCES "gender_experiences"("salon_id", "segment") ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_salon_id_fkey" FOREIGN KEY ("salon_id") REFERENCES "salons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cms_pages" ADD CONSTRAINT "cms_pages_salon_id_fkey" FOREIGN KEY ("salon_id") REFERENCES "salons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cms_sections" ADD CONSTRAINT "cms_sections_salon_id_fkey" FOREIGN KEY ("salon_id") REFERENCES "salons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cms_sections" ADD CONSTRAINT "cms_sections_salon_id_segment_fkey" FOREIGN KEY ("salon_id", "segment") REFERENCES "gender_experiences"("salon_id", "segment") ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "cms_sections" ADD CONSTRAINT "cms_sections_salon_id_page_slug_fkey" FOREIGN KEY ("salon_id", "page_slug") REFERENCES "cms_pages"("salon_id", "slug") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "media" ADD CONSTRAINT "media_salon_id_fkey" FOREIGN KEY ("salon_id") REFERENCES "salons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "settings" ADD CONSTRAINT "settings_salon_id_fkey" FOREIGN KEY ("salon_id") REFERENCES "salons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_salon_id_fkey" FOREIGN KEY ("salon_id") REFERENCES "salons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
