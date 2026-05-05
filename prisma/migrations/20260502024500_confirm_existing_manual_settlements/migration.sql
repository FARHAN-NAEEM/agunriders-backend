UPDATE "Settlement"
SET "status" = 'CONFIRMED',
    "confirmedAt" = COALESCE("confirmedAt", "createdAt")
WHERE "source" = 'MANUAL'
  AND "status" = 'PENDING';

INSERT INTO "Settlement" (
  "id",
  "tourId",
  "paidById",
  "receivedById",
  "amount",
  "paymentMethod",
  "status",
  "source",
  "loanId",
  "note",
  "createdAt",
  "updatedAt"
)
SELECT
  md5(random()::text || clock_timestamp()::text || loan."id"),
  loan."tourId",
  loan."borrowerId",
  loan."lenderId",
  loan."amount",
  'CASH',
  'PENDING',
  'LOAN',
  loan."id",
  CASE
    WHEN loan."reason" IS NOT NULL AND trim(loan."reason") <> ''
      THEN 'Auto generated from loan. Reason: ' || trim(loan."reason")
    ELSE 'Auto generated from loan'
  END,
  loan."createdAt",
  CURRENT_TIMESTAMP
FROM "Loan" loan
LEFT JOIN "Settlement" settlement ON settlement."loanId" = loan."id"
WHERE loan."loanType" = 'MEMBER_TO_MEMBER'
  AND loan."borrowerId" IS NOT NULL
  AND settlement."id" IS NULL;
