-- CreateEnum
CREATE TYPE "RenewalRequestStatus" AS ENUM ('pending', 'approved', 'rejected', 'cancelled');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AdminNotificationType" ADD VALUE 'renewal_request';
ALTER TYPE "AdminNotificationType" ADD VALUE 'renewal_request_updated';

-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'investment_renewal_request_reviewed';

-- AlterTable
ALTER TABLE "BusinessSettings" ADD COLUMN     "renewal_reminder_days" INTEGER[] DEFAULT ARRAY[15, 7, 3]::INTEGER[];

-- AlterTable
ALTER TABLE "referral_codes" ALTER COLUMN "expiresAt" SET DEFAULT ((now() AT TIME ZONE 'Asia/Dhaka') + interval '1 year');

-- CreateTable
CREATE TABLE "investment_renewal_reminders" (
    "id" UUID NOT NULL,
    "days_before" INTEGER NOT NULL,
    "end_date" DATE NOT NULL,
    "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "investment_id" UUID NOT NULL,
    "notification_id" UUID,

    CONSTRAINT "investment_renewal_reminders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "investment_renewal_requests" (
    "id" UUID NOT NULL,
    "status" "RenewalRequestStatus" NOT NULL DEFAULT 'pending',
    "requested_period_months" INTEGER,
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMP(3),
    "rejection_reason" VARCHAR(500),
    "admin_note" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "investment_id" UUID NOT NULL,
    "investor_id" UUID NOT NULL,

    CONSTRAINT "investment_renewal_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "investment_renewal_reminders_notification_id_key" ON "investment_renewal_reminders"("notification_id");

-- CreateIndex
CREATE INDEX "investment_renewal_reminders_sent_at_idx" ON "investment_renewal_reminders"("sent_at");

-- CreateIndex
CREATE UNIQUE INDEX "investment_renewal_reminders_investment_id_end_date_days_be_key" ON "investment_renewal_reminders"("investment_id", "end_date", "days_before");

-- CreateIndex
CREATE INDEX "investment_renewal_requests_investment_id_status_idx" ON "investment_renewal_requests"("investment_id", "status");

-- CreateIndex
CREATE INDEX "investment_renewal_requests_investor_id_status_idx" ON "investment_renewal_requests"("investor_id", "status");

-- CreateIndex
CREATE INDEX "investment_renewal_requests_status_created_at_idx" ON "investment_renewal_requests"("status", "created_at");

-- AddForeignKey
ALTER TABLE "investment_renewal_reminders" ADD CONSTRAINT "investment_renewal_reminders_investment_id_fkey" FOREIGN KEY ("investment_id") REFERENCES "investments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investment_renewal_reminders" ADD CONSTRAINT "investment_renewal_reminders_notification_id_fkey" FOREIGN KEY ("notification_id") REFERENCES "investor_notifications"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investment_renewal_requests" ADD CONSTRAINT "investment_renewal_requests_investment_id_fkey" FOREIGN KEY ("investment_id") REFERENCES "investments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investment_renewal_requests" ADD CONSTRAINT "investment_renewal_requests_investor_id_fkey" FOREIGN KEY ("investor_id") REFERENCES "investors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
