BEGIN;
DELETE FROM "UserSession" sessions USING "User" accounts
WHERE sessions."userId" = accounts."id"
  AND accounts."email" LIKE 'toyverse.fixture.%@example.test'
  AND accounts."passwordSetupRequired" = true
  AND accounts."passwordHash" IS NULL;
COMMIT;
