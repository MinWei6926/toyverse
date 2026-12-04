BEGIN;

CREATE TEMP TABLE "_ToyverseOperatorIdMap" ("oldId" TEXT PRIMARY KEY, "newId" TEXT NOT NULL);
WITH base AS (
  SELECT COALESCE(MAX(substring("id" from 2)::bigint), 0) AS n
  FROM "User" WHERE "id" ~ '^A[0-9]{6}$'
), candidates AS (
  SELECT "id", row_number() OVER (ORDER BY "id") AS offset
  FROM "User" WHERE "id" !~ '^A[0-9]{6}$'
)
INSERT INTO "_ToyverseOperatorIdMap" ("oldId", "newId")
SELECT candidates."id", 'A' || lpad((base.n + candidates.offset)::text, 6, '0')
FROM candidates CROSS JOIN base;

UPDATE "AuditLog" audit SET "entityId" = ids."newId"
FROM "_ToyverseOperatorIdMap" ids
WHERE audit."entity" = 'User' AND audit."entityId" = ids."oldId";
UPDATE "User" users SET "id" = ids."newId"
FROM "_ToyverseOperatorIdMap" ids WHERE users."id" = ids."oldId";
SELECT setval('tv_user_id_seq', COALESCE((SELECT MAX(substring("id" from 2)::bigint) FROM "User" WHERE "id" ~ '^A[0-9]{6}$'), 1), true);

DROP TABLE "_ToyverseOperatorIdMap";
COMMIT;
