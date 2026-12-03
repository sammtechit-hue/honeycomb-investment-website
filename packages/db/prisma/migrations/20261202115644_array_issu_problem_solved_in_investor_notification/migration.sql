-- DropIndex
DROP INDEX "investment_renewal_reminders_notification_id_key";

-- AlterTable
ALTER TABLE "referral_codes" ALTER COLUMN "expiresAt" SET DEFAULT ((now() AT TIME ZONE 'Asia/Dhaka') + interval '1 year');
