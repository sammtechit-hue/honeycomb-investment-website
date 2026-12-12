/*
  Warnings:

  - The values [disbursement_item_paid] on the enum `InvestorNotificationType` will be removed. If these variants are still used in the database, this will fail.
  - Made the column `requested_period_months` on table `investment_renewal_requests` required. This step will fail if there are existing NULL values in that column.

*/
-- Data cleanup before the enum value is dropped.
-- Rows referencing `disbursement_item_paid` would make the casts below fail
-- because the value is no longer part of `InvestorNotificationType`. The
-- notification type is being removed, so its preferences/history are dead data.
DELETE FROM "investor_notification_preferences" WHERE "type"::text = 'disbursement_item_paid';
DELETE FROM "investor_notifications" WHERE "type"::text = 'disbursement_item_paid';

-- AlterEnum
BEGIN;
CREATE TYPE "InvestorNotificationType_new" AS ENUM ('investment_renewal', 'monthly_profit_cycle_generated', 'investor_activated', 'investor_profile_updated', 'investment_activated');
ALTER TABLE "investor_notification_preferences" ALTER COLUMN "type" TYPE "InvestorNotificationType_new" USING ("type"::text::"InvestorNotificationType_new");
ALTER TABLE "investor_notifications" ALTER COLUMN "type" TYPE "InvestorNotificationType_new" USING ("type"::text::"InvestorNotificationType_new");
ALTER TYPE "InvestorNotificationType" RENAME TO "InvestorNotificationType_old";
ALTER TYPE "InvestorNotificationType_new" RENAME TO "InvestorNotificationType";
DROP TYPE "InvestorNotificationType_old";
COMMIT;

-- AlterTable
ALTER TABLE "investment_renewal_requests" ALTER COLUMN "requested_period_months" SET NOT NULL;

-- AlterTable
ALTER TABLE "referral_codes" ALTER COLUMN "expiresAt" SET DEFAULT ((now() AT TIME ZONE 'Asia/Dhaka') + interval '1 year');
