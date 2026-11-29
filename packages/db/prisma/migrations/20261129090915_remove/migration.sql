/*
  Warnings:

  - You are about to drop the column `withdrawal_method` on the `withdrawal_requests` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "referral_codes" ALTER COLUMN "expiresAt" SET DEFAULT ((now() AT TIME ZONE 'Asia/Dhaka') + interval '1 year');

-- AlterTable
ALTER TABLE "withdrawal_requests" DROP COLUMN "withdrawal_method";
