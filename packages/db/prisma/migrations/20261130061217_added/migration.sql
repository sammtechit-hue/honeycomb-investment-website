/*
  Warnings:

  - You are about to drop the column `amount` on the `investments` table. All the data in the column will be lost.
  - Added the required column `currentAmount` to the `investments` table without a default value. This is not possible if the table is not empty.
  - Added the required column `initialAmount` to the `investments` table without a default value. This is not possible if the table is not empty.
  - Added the required column `withdrawnAmount` to the `investments` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "investments" DROP COLUMN "amount",
ADD COLUMN     "currentAmount" DECIMAL(14,2) NOT NULL,
ADD COLUMN     "initialAmount" DECIMAL(14,2) NOT NULL,
ADD COLUMN     "withdrawnAmount" DECIMAL(14,2) NOT NULL;

-- AlterTable
ALTER TABLE "referral_codes" ALTER COLUMN "expiresAt" SET DEFAULT ((now() AT TIME ZONE 'Asia/Dhaka') + interval '1 year');
