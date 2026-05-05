UPDATE "Settlement"
SET "note" = replace("note", 'Auto generated from loan. Reason: ', 'লোন থেকে অটো তৈরি। কারণ: ')
WHERE "note" LIKE 'Auto generated from loan. Reason:%';

UPDATE "Settlement"
SET "note" = 'লোন থেকে অটো তৈরি'
WHERE "note" = 'Auto generated from loan';

UPDATE "Settlement"
SET "note" = replace("note", 'Expense: ', 'খরচ: ')
WHERE "note" LIKE 'Expense:%';

UPDATE "Settlement"
SET "note" = replace("note", 'Fuel: ', 'ফুয়েল: ')
WHERE "note" LIKE 'Fuel:%';
