INSERT INTO "Settlement" (
  "id",
  "tourId",
  "paidById",
  "receivedById",
  "amount",
  "paymentMethod",
  "status",
  "source",
  "expenseId",
  "note",
  "createdAt",
  "updatedAt"
)
SELECT
  md5(random()::text || clock_timestamp()::text || expense."id" || member."userId"),
  expense."tourId",
  member."userId",
  expense."paidById",
  member."shareAmount",
  'CASH',
  'PENDING',
  'EXPENSE',
  expense."id",
  'Expense: ' || expense."title" || ' (' || expense."category" || ')',
  expense."createdAt",
  CURRENT_TIMESTAMP
FROM "Expense" expense
JOIN "ExpenseMember" member ON member."expenseId" = expense."id"
LEFT JOIN "Settlement" settlement
  ON settlement."expenseId" = expense."id"
  AND settlement."paidById" = member."userId"
  AND settlement."receivedById" = expense."paidById"
WHERE member."userId" <> expense."paidById"
  AND member."shareAmount" > 0
  AND settlement."id" IS NULL;

INSERT INTO "Settlement" (
  "id",
  "tourId",
  "paidById",
  "receivedById",
  "amount",
  "paymentMethod",
  "status",
  "source",
  "fuelExpenseId",
  "note",
  "createdAt",
  "updatedAt"
)
SELECT
  md5(random()::text || clock_timestamp()::text || fuel."id" || member."userId"),
  fuel."tourId",
  member."userId",
  fuel."paidById",
  member."shareAmount",
  'CASH',
  'PENDING',
  'FUEL',
  fuel."id",
  'Fuel: ' || fuel."vehicleName",
  fuel."createdAt",
  CURRENT_TIMESTAMP
FROM "FuelExpense" fuel
JOIN "FuelExpenseMember" member ON member."fuelExpenseId" = fuel."id"
LEFT JOIN "Settlement" settlement
  ON settlement."fuelExpenseId" = fuel."id"
  AND settlement."paidById" = member."userId"
  AND settlement."receivedById" = fuel."paidById"
WHERE member."userId" <> fuel."paidById"
  AND member."shareAmount" > 0
  AND settlement."id" IS NULL;
