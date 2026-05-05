ALTER TYPE "SettlementSource" ADD VALUE IF NOT EXISTS 'EXPENSE';
ALTER TYPE "SettlementSource" ADD VALUE IF NOT EXISTS 'FUEL';

ALTER TABLE "Settlement"
ADD COLUMN "expenseId" TEXT,
ADD COLUMN "fuelExpenseId" TEXT;

CREATE INDEX "Settlement_expenseId_idx" ON "Settlement"("expenseId");
CREATE INDEX "Settlement_fuelExpenseId_idx" ON "Settlement"("fuelExpenseId");

CREATE UNIQUE INDEX "Settlement_expense_auto_key" ON "Settlement"("expenseId", "paidById", "receivedById");
CREATE UNIQUE INDEX "Settlement_fuel_auto_key" ON "Settlement"("fuelExpenseId", "paidById", "receivedById");

ALTER TABLE "Settlement"
ADD CONSTRAINT "Settlement_expenseId_fkey"
FOREIGN KEY ("expenseId") REFERENCES "Expense"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Settlement"
ADD CONSTRAINT "Settlement_fuelExpenseId_fkey"
FOREIGN KEY ("fuelExpenseId") REFERENCES "FuelExpense"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
