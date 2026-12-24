-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'CREDIT';

-- AlterTable
ALTER TABLE "Guest" ADD COLUMN "creditBalance" DECIMAL(12,2) NOT NULL DEFAULT 0;
