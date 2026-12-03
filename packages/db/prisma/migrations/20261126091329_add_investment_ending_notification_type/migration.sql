-- AlterEnum
ALTER TYPE "AdminNotificationType" ADD VALUE 'investment_ending';

-- AlterTable
ALTER TABLE "referral_codes" ALTER COLUMN "expiresAt" SET DEFAULT ((now() AT TIME ZONE 'Asia/Dhaka') + interval '1 year');
