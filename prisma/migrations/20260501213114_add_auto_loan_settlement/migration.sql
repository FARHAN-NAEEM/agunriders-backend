/*
  Warnings:

  - A unique constraint covering the columns `[loanId]` on the table `Settlement` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('PENDING', 'CONFIRMED');

-- CreateEnum
CREATE TYPE "SettlementSource" AS ENUM ('MANUAL', 'LOAN');

-- AlterTable
ALTER TABLE "Settlement" ADD COLUMN     "confirmedAt" TIMESTAMP(3),
ADD COLUMN     "loanId" TEXT,
ADD COLUMN     "source" "SettlementSource" NOT NULL DEFAULT 'MANUAL',
ADD COLUMN     "status" "SettlementStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE UNIQUE INDEX "Settlement_loanId_key" ON "Settlement"("loanId");

-- CreateIndex
CREATE INDEX "Settlement_tourId_idx" ON "Settlement"("tourId");

-- CreateIndex
CREATE INDEX "Settlement_paidById_idx" ON "Settlement"("paidById");

-- CreateIndex
CREATE INDEX "Settlement_receivedById_idx" ON "Settlement"("receivedById");

-- CreateIndex
CREATE INDEX "Settlement_status_idx" ON "Settlement"("status");

-- CreateIndex
CREATE INDEX "Settlement_source_idx" ON "Settlement"("source");

-- AddForeignKey
ALTER TABLE "Settlement" ADD CONSTRAINT "Settlement_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
