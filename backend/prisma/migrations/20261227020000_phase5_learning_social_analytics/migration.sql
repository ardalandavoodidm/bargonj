-- Phase 5 of 8: Real Knowledge Profile, Learning Paths & Certificates,
-- Real Competitions/Duels/Teams/Leagues/Leaderboard Snapshots,
-- Notifications Preferences & Delivery Logs.
-- Additive migration preserving all Phase 1-4 records.

-- 1. NotificationCategory enum extensions
ALTER TYPE "NotificationCategory" ADD VALUE IF NOT EXISTS 'learning';
ALTER TYPE "NotificationCategory" ADD VALUE IF NOT EXISTS 'quiz';
ALTER TYPE "NotificationCategory" ADD VALUE IF NOT EXISTS 'duel';
ALTER TYPE "NotificationCategory" ADD VALUE IF NOT EXISTS 'deadline';
ALTER TYPE "NotificationCategory" ADD VALUE IF NOT EXISTS 'badge';

-- 2. User Product Knowledge Profile (separates viewing from real mastery)
CREATE TABLE IF NOT EXISTS "UserProductKnowledge" (
  "id" UUID PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "productId" UUID NOT NULL,
  "studied" BOOLEAN NOT NULL DEFAULT FALSE,
  "studiedAt" TIMESTAMP(3),
  "viewCount" INTEGER NOT NULL DEFAULT 0,
  "questionsAnswered" INTEGER NOT NULL DEFAULT 0,
  "correctAnswers" INTEGER NOT NULL DEFAULT 0,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "accuracyPercent" INTEGER NOT NULL DEFAULT 0,
  "masteryLevel" VARCHAR(24) NOT NULL DEFAULT 'not_started',
  "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("userId", "productId")
);
CREATE INDEX IF NOT EXISTS "UserProductKnowledge_userId_masteryLevel_idx"
  ON "UserProductKnowledge"("userId", "masteryLevel");
CREATE INDEX IF NOT EXISTS "UserProductKnowledge_productId_masteryLevel_idx"
  ON "UserProductKnowledge"("productId", "masteryLevel");

-- 3. Learning Path Assignments & Enrollments (prerequisites, pass score, deadlines, certificates)
CREATE TABLE IF NOT EXISTS "LearningPathAssignment" (
  "id" UUID PRIMARY KEY,
  "pathId" UUID NOT NULL REFERENCES "LearningPath"("id") ON DELETE CASCADE,
  "companyId" UUID,
  "branchId" UUID,
  "unitId" UUID,
  "department" VARCHAR(120),
  "positionId" UUID,
  "prerequisitePathId" UUID,
  "isMandatory" BOOLEAN NOT NULL DEFAULT FALSE,
  "passScorePercent" INTEGER NOT NULL DEFAULT 80,
  "maxAttempts" INTEGER NOT NULL DEFAULT 3,
  "dueAt" TIMESTAMP(3),
  "issueCertificate" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdByUserId" UUID NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "LearningPathAssignment_org_idx"
  ON "LearningPathAssignment"("companyId", "branchId", "unitId", "department", "positionId");
CREATE INDEX IF NOT EXISTS "LearningPathAssignment_pathId_idx"
  ON "LearningPathAssignment"("pathId", "isMandatory", "dueAt");

CREATE TABLE IF NOT EXISTS "UserLearningPathEnrollment" (
  "id" UUID PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "pathId" UUID NOT NULL REFERENCES "LearningPath"("id") ON DELETE CASCADE,
  "status" VARCHAR(24) NOT NULL DEFAULT 'assigned',
  "progressPercent" INTEGER NOT NULL DEFAULT 0,
  "bestScorePercent" INTEGER NOT NULL DEFAULT 0,
  "attemptsUsed" INTEGER NOT NULL DEFAULT 0,
  "certificateCode" VARCHAR(80) UNIQUE,
  "completedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("userId", "pathId")
);
CREATE INDEX IF NOT EXISTS "UserLearningPathEnrollment_userId_status_idx"
  ON "UserLearningPathEnrollment"("userId", "status");

-- 4. Social, Competitions, Duels, Teams, Leagues, Snapshots & Campaigns
ALTER TABLE "Competition"
  ADD COLUMN IF NOT EXISTS "companyId" UUID,
  ADD COLUMN IF NOT EXISTS "prizeDistributedAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "Competition_companyId_status_idx"
  ON "Competition"("companyId", "status", "startsAt", "endsAt");

ALTER TABLE "CompetitionParticipant"
  ADD COLUMN IF NOT EXISTS "accuracyPercent" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "totalTimeSeconds" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "rewardGrantedAt" TIMESTAMP(3);

ALTER TABLE "Duel"
  ADD COLUMN IF NOT EXISTS "companyId" UUID,
  ADD COLUMN IF NOT EXISTS "questionIds" JSONB,
  ADD COLUMN IF NOT EXISTS "timeLimitSeconds" INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS "rewardCoins" INTEGER NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS "rewardXp" INTEGER NOT NULL DEFAULT 40,
  ADD COLUMN IF NOT EXISTS "challengerCorrect" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "challengerTimeSeconds" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "challengerSubmittedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "opponentCorrect" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "opponentTimeSeconds" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "opponentSubmittedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "declineReason" VARCHAR(300),
  ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "prizeGrantedAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "Duel_companyId_status_expiresAt_idx"
  ON "Duel"("companyId", "status", "expiresAt");

ALTER TABLE "Team"
  ADD COLUMN IF NOT EXISTS "companyId" UUID,
  ADD COLUMN IF NOT EXISTS "branchId" UUID,
  ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT TRUE;
CREATE INDEX IF NOT EXISTS "Team_companyId_isActive_idx"
  ON "Team"("companyId", "isActive");

ALTER TABLE "LeagueSeason"
  ADD COLUMN IF NOT EXISTS "companyId" UUID,
  ADD COLUMN IF NOT EXISTS "promotionCount" INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS "relegationCount" INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS "settledAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "LeagueSeason_companyId_isActive_endsAt_idx"
  ON "LeagueSeason"("companyId", "isActive", "endsAt");

ALTER TABLE "LeagueMember"
  ADD COLUMN IF NOT EXISTS "finalRank" INTEGER,
  ADD COLUMN IF NOT EXISTS "outcome" VARCHAR(24),
  ADD COLUMN IF NOT EXISTS "rewardGrantedAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "LeaderboardSnapshot" (
  "id" UUID PRIMARY KEY,
  "scope" VARCHAR(40) NOT NULL,
  "scopeId" VARCHAR(128),
  "periodKey" VARCHAR(40) NOT NULL,
  "rows" JSONB NOT NULL,
  "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("scope", "scopeId", "periodKey")
);
CREATE INDEX IF NOT EXISTS "LeaderboardSnapshot_scope_generatedAt_idx"
  ON "LeaderboardSnapshot"("scope", "generatedAt");

ALTER TABLE "Campaign"
  ADD COLUMN IF NOT EXISTS "companyId" UUID,
  ADD COLUMN IF NOT EXISTS "bonusDistributedAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "Campaign_companyId_active_idx"
  ON "Campaign"("companyId", "isActive", "startsAt", "endsAt");

-- 5. Notification Preferences & Delivery Logs
CREATE TABLE IF NOT EXISTS "UserNotificationPreference" (
  "userId" UUID PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE,
  "inAppEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "emailEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
  "smsEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
  "quietHoursStart" VARCHAR(5),
  "quietHoursEnd" VARCHAR(5),
  "disabledCategories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "NotificationDeliveryLog" (
  "id" UUID PRIMARY KEY,
  "notificationId" UUID NOT NULL REFERENCES "Notification"("id") ON DELETE CASCADE,
  "channel" VARCHAR(16) NOT NULL,
  "status" VARCHAR(24) NOT NULL,
  "providerRef" VARCHAR(160),
  "errorMessage" VARCHAR(300),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "NotificationDeliveryLog_notif_channel_idx"
  ON "NotificationDeliveryLog"("notificationId", "channel");
