-- CreateEnum
CREATE TYPE "InvestorNotificationType" AS ENUM ('investment_renewal', 'monthly_profit_cycle_generated', 'disbursement_item_paid', 'investor_activated', 'investor_profile_updated', 'investment_activated');

-- CreateEnum
CREATE TYPE "AnnouncementStatus" AS ENUM ('draft', 'published', 'archived');

-- CreateEnum
CREATE TYPE "AnnouncementPriority" AS ENUM ('normal', 'important', 'urgent');

-- AlterTable
ALTER TABLE "referral_codes" ALTER COLUMN "expiresAt" SET DEFAULT ((now() AT TIME ZONE 'Asia/Dhaka') + interval '1 year');

-- CreateTable
CREATE TABLE "investor_notification_preferences" (
    "id" UUID NOT NULL,
    "type" "InvestorNotificationType" NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "investor_id" UUID NOT NULL,

    CONSTRAINT "investor_notification_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "investor_notifications" (
    "id" UUID NOT NULL,
    "type" "InvestorNotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" VARCHAR(500),
    "reference_id" UUID,
    "click_link" TEXT,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "investor_id" UUID NOT NULL,

    CONSTRAINT "investor_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcements" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "priority" "AnnouncementPriority" NOT NULL DEFAULT 'normal',
    "status" "AnnouncementStatus" NOT NULL DEFAULT 'draft',
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "attachment_url" TEXT,
    "published_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "created_by_id" UUID NOT NULL,
    "updated_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "investor_notification_preferences_investor_id_type_key" ON "investor_notification_preferences"("investor_id", "type");

-- CreateIndex
CREATE INDEX "investor_notifications_investor_id_is_read_created_at_idx" ON "investor_notifications"("investor_id", "is_read", "created_at");

-- CreateIndex
CREATE INDEX "investor_notifications_investor_id_type_idx" ON "investor_notifications"("investor_id", "type");

-- CreateIndex
CREATE INDEX "announcements_status_published_at_idx" ON "announcements"("status", "published_at");

-- CreateIndex
CREATE INDEX "announcements_expires_at_idx" ON "announcements"("expires_at");

-- CreateIndex
CREATE INDEX "announcements_created_by_id_idx" ON "announcements"("created_by_id");

-- AddForeignKey
ALTER TABLE "investor_notification_preferences" ADD CONSTRAINT "investor_notification_preferences_investor_id_fkey" FOREIGN KEY ("investor_id") REFERENCES "investors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investor_notifications" ADD CONSTRAINT "investor_notifications_investor_id_fkey" FOREIGN KEY ("investor_id") REFERENCES "investors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "admin_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "admin_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
