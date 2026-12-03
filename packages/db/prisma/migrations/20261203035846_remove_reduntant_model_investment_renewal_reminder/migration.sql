/*
  Warnings:

  - You are about to drop the `investment_renewal_reminders` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "investment_renewal_reminders" DROP CONSTRAINT "investment_renewal_reminders_investment_id_fkey";

-- DropForeignKey
ALTER TABLE "investment_renewal_reminders" DROP CONSTRAINT "investment_renewal_reminders_notification_id_fkey";

-- AlterTable
ALTER TABLE "referral_codes" ALTER COLUMN "expiresAt" SET DEFAULT ((now() AT TIME ZONE 'Asia/Dhaka') + interval '1 year');

-- DropTable
DROP TABLE "investment_renewal_reminders";
