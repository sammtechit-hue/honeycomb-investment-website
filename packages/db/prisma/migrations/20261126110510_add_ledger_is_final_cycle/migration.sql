-- AlterTable
ALTER TABLE "monthly_profit_ledger" ADD COLUMN     "is_final_cycle" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "referral_codes" ALTER COLUMN "expiresAt" SET DEFAULT ((now() AT TIME ZONE 'Asia/Dhaka') + interval '1 year');
