DROP INDEX "Reminder_id_idx";--> statement-breakpoint
DROP INDEX "Reminder_userId_idx";--> statement-breakpoint
DROP INDEX "AocLeaderboard_guildId_idx";--> statement-breakpoint
DROP INDEX "ServerChannelsSettings_guildId_idx";--> statement-breakpoint
CREATE INDEX "ReferralCode_guildId_service_expiry_date_idx" ON "ReferralCode" ("guildId","service","expiry_date");--> statement-breakpoint
CREATE INDEX "ReferralCode_userId_guildId_idx" ON "ReferralCode" ("userId","guildId");--> statement-breakpoint
-- Makes the dedupe below recoverable; drop this table once the dedupe has been verified.
CREATE TABLE "ReferralCode_dedupe_backup" AS SELECT rc.* FROM "ReferralCode" rc WHERE EXISTS (SELECT 1 FROM "ReferralCode" o WHERE o."guildId" = rc."guildId" AND o."userId" = rc."userId" AND o."service" = rc."service" AND o."id" <> rc."id");--> statement-breakpoint
-- Keeps the latest-expiring code per (guildId, userId, service) so the unique index below can be built.
DELETE FROM "ReferralCode" AS rc
USING (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "guildId", "userId", "service" ORDER BY "expiry_date" DESC, "id" DESC) AS "rn"
  FROM "ReferralCode"
) AS ranked
WHERE rc."id" = ranked."id" AND ranked."rn" > 1;--> statement-breakpoint
CREATE UNIQUE INDEX "ReferralCode_guildId_userId_service_key" ON "ReferralCode" ("guildId","userId","service");--> statement-breakpoint
CREATE INDEX "Reminder_userId_guildId_onTimestamp_idx" ON "Reminder" ("userId","guildId","onTimestamp");--> statement-breakpoint
CREATE INDEX "Reminder_onTimestamp_idx" ON "Reminder" ("onTimestamp");--> statement-breakpoint
CREATE INDEX "User_reputation_idx" ON "User" ("reputation");