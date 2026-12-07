/*
  Warnings:

  - You are about to drop the column `reviewed_by` on the `investment_renewal_requests` table. All the data in the column will be lost.
  - Added the required column `previousAgreementEndDate` to the `investment_renewal_requests` table without a default value. This is not possible if the table is not empty.
  - Added the required column `previousPeriodMonths` to the `investment_renewal_requests` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "investment_renewal_requests" DROP COLUMN "reviewed_by",
ADD COLUMN     "previousAgreementEndDate" DATE NOT NULL,
ADD COLUMN     "previousPeriodMonths" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "referral_codes" ALTER COLUMN "expiresAt" SET DEFAULT ((now() AT TIME ZONE 'Asia/Dhaka') + interval '1 year');
