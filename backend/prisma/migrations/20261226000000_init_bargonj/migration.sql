-- BARGONJ Phase 1 Initial Migration (PostgreSQL 16+)
-- Versioned baseline migration matching /backend/prisma/schema.prisma
-- Run with: npx prisma migrate deploy

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enums
CREATE TYPE "UserRole" AS ENUM ('admin', 'content_manager', 'employee');
CREATE TYPE "ContentStatus" AS ENUM ('Draft', 'PendingReview', 'Published', 'Archived');
CREATE TYPE "QuestionType" AS ENUM ('multiple_choice', 'true_false', 'image_choice', 'scenario', 'ordering');
CREATE TYPE "QuestionDifficulty" AS ENUM ('easy', 'medium', 'hard');
CREATE TYPE "CoinTxType" AS ENUM ('GAME_REWARD', 'STREAK_BONUS', 'MISSION_REWARD', 'COMPETITION_PRIZE', 'REWARD_REDEMPTION', 'ADMIN_ADJUSTMENT');
CREATE TYPE "RedemptionStatus" AS ENUM ('PENDING_FULFILLMENT', 'FULFILLED', 'CANCELLED');
CREATE TYPE "CompetitionStatus" AS ENUM ('draft', 'upcoming', 'active', 'completed', 'archived');
CREATE TYPE "DuelStatus" AS ENUM ('pending', 'active', 'completed', 'declined', 'expired');
CREATE TYPE "NotificationCategory" AS ENUM ('streak', 'competition', 'reward', 'system');
CREATE TYPE "MigrationMode" AS ENUM ('dry_run', 'live');
CREATE TYPE "MigrationStatus" AS ENUM ('running', 'completed', 'failed');

-- Users & Isolated PII
CREATE TABLE "User" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "legacyId" VARCHAR(128),
  "displayName" VARCHAR(160) NOT NULL,
  "department" VARCHAR(120) NOT NULL DEFAULT 'general',
  "jobTitle" VARCHAR(160),
  "role" "UserRole" NOT NULL DEFAULT 'employee',
  "avatarUrl" VARCHAR(512),
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "User_legacyId_key" ON "User"("legacyId");
CREATE INDEX "User_role_isActive_idx" ON "User"("role", "isActive");
CREATE INDEX "User_department_isActive_idx" ON "User"("department", "isActive");

CREATE TABLE "UserPrivateInfo" (
  "userId" UUID NOT NULL,
  "email" VARCHAR(254),
  "phone" VARCHAR(32),
  "employeeCode" VARCHAR(64),
  "passwordHash" VARCHAR(255),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "UserPrivateInfo_pkey" PRIMARY KEY ("userId"),
  CONSTRAINT "UserPrivateInfo_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "UserPrivateInfo_email_key" ON "UserPrivateInfo"("email");
CREATE UNIQUE INDEX "UserPrivateInfo_employeeCode_key" ON "UserPrivateInfo"("employeeCode");

CREATE TABLE "AdminRegistry" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "grantedByUserId" UUID,
  "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "AdminRegistry_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AdminRegistry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AdminRegistry_userId_key" ON "AdminRegistry"("userId");
CREATE INDEX "AdminRegistry_revokedAt_idx" ON "AdminRegistry"("revokedAt");

-- Catalog & Versioning
CREATE TABLE "ProductCategory" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "legacyId" VARCHAR(128),
  "slug" VARCHAR(120) NOT NULL,
  "nameFa" VARCHAR(160) NOT NULL,
  "nameEn" VARCHAR(160),
  "description" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProductCategory_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProductCategory_legacyId_key" ON "ProductCategory"("legacyId");
CREATE UNIQUE INDEX "ProductCategory_slug_key" ON "ProductCategory"("slug");
CREATE INDEX "ProductCategory_isActive_sortOrder_idx" ON "ProductCategory"("isActive", "sortOrder");

CREATE TABLE "Product" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "legacyId" VARCHAR(128),
  "slug" VARCHAR(200) NOT NULL,
  "categoryId" UUID NOT NULL,
  "nameFa" VARCHAR(200) NOT NULL,
  "nameEn" VARCHAR(200),
  "brand" VARCHAR(100) NOT NULL,
  "sku" VARCHAR(80),
  "summary" TEXT NOT NULL,
  "keyFacts" JSONB,
  "nutritionInfo" JSONB,
  "imageUrl" VARCHAR(512),
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "contentStatus" "ContentStatus" NOT NULL DEFAULT 'Draft',
  "isArchived" BOOLEAN NOT NULL DEFAULT false,
  "sourceVerified" BOOLEAN NOT NULL DEFAULT false,
  "versionNumber" INTEGER NOT NULL DEFAULT 1,
  "createdByUserId" UUID,
  "updatedByUserId" UUID,
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Product_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ProductCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Product_legacyId_key" ON "Product"("legacyId");
CREATE UNIQUE INDEX "Product_slug_key" ON "Product"("slug");
CREATE UNIQUE INDEX "Product_sku_key" ON "Product"("sku");
CREATE INDEX "Product_contentStatus_isArchived_updatedAt_idx" ON "Product"("contentStatus", "isArchived", "updatedAt");
CREATE INDEX "Product_categoryId_contentStatus_idx" ON "Product"("categoryId", "contentStatus");
CREATE INDEX "Product_brand_idx" ON "Product"("brand");

CREATE TABLE "Question" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "legacyId" VARCHAR(128),
  "productId" UUID NOT NULL,
  "questionType" "QuestionType" NOT NULL,
  "difficulty" "QuestionDifficulty" NOT NULL DEFAULT 'medium',
  "prompt" TEXT NOT NULL,
  "explanation" TEXT,
  "payload" JSONB NOT NULL,
  "points" INTEGER NOT NULL DEFAULT 10,
  "contentStatus" "ContentStatus" NOT NULL DEFAULT 'Draft',
  "isArchived" BOOLEAN NOT NULL DEFAULT false,
  "versionNumber" INTEGER NOT NULL DEFAULT 1,
  "createdByUserId" UUID,
  "updatedByUserId" UUID,
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Question_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Question_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Question_legacyId_key" ON "Question"("legacyId");
CREATE INDEX "Question_productId_contentStatus_isArchived_idx" ON "Question"("productId", "contentStatus", "isArchived");
CREATE INDEX "Question_contentStatus_difficulty_idx" ON "Question"("contentStatus", "difficulty");

CREATE TABLE "LearningMaterial" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "legacyId" VARCHAR(128),
  "productId" UUID,
  "title" VARCHAR(200) NOT NULL,
  "materialType" VARCHAR(40) NOT NULL,
  "summary" TEXT,
  "body" TEXT,
  "mediaUrl" VARCHAR(512),
  "estimatedMins" INTEGER NOT NULL DEFAULT 3,
  "contentStatus" "ContentStatus" NOT NULL DEFAULT 'Draft',
  "isArchived" BOOLEAN NOT NULL DEFAULT false,
  "versionNumber" INTEGER NOT NULL DEFAULT 1,
  "createdByUserId" UUID,
  "updatedByUserId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LearningMaterial_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "LearningMaterial_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "LearningMaterial_legacyId_key" ON "LearningMaterial"("legacyId");
CREATE INDEX "LearningMaterial_contentStatus_isArchived_idx" ON "LearningMaterial"("contentStatus", "isArchived");

CREATE TABLE "LearningPath" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "legacyId" VARCHAR(128),
  "title" VARCHAR(200) NOT NULL,
  "description" TEXT,
  "department" VARCHAR(120),
  "nodeIds" JSONB NOT NULL,
  "status" "ContentStatus" NOT NULL DEFAULT 'Draft',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LearningPath_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LearningPath_legacyId_key" ON "LearningPath"("legacyId");

CREATE TABLE "ContentVersion" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "entityType" VARCHAR(40) NOT NULL,
  "entityId" UUID NOT NULL,
  "productId" UUID,
  "questionId" UUID,
  "materialId" UUID,
  "versionNumber" INTEGER NOT NULL,
  "action" VARCHAR(60) NOT NULL,
  "changeNote" TEXT,
  "snapshot" JSONB NOT NULL,
  "authorUserId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ContentVersion_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ContentVersion_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ContentVersion_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ContentVersion_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "LearningMaterial"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ContentVersion_entityType_entityId_versionNumber_key" ON "ContentVersion"("entityType", "entityId", "versionNumber");
CREATE INDEX "ContentVersion_entityType_entityId_createdAt_idx" ON "ContentVersion"("entityType", "entityId", "createdAt");

-- Progress, Streaks, Sessions & Spaced Repetition
CREATE TABLE "UserLearningProgress" (
  "userId" UUID NOT NULL,
  "totalXp" INTEGER NOT NULL DEFAULT 0,
  "level" INTEGER NOT NULL DEFAULT 1,
  "coinBalance" INTEGER NOT NULL DEFAULT 0,
  "currentStreak" INTEGER NOT NULL DEFAULT 0,
  "longestStreak" INTEGER NOT NULL DEFAULT 0,
  "bestAnswerStreak" INTEGER NOT NULL DEFAULT 0,
  "questionsAnswered" INTEGER NOT NULL DEFAULT 0,
  "correctAnswers" INTEGER NOT NULL DEFAULT 0,
  "lastActiveDate" VARCHAR(10),
  "lastSessionAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "UserLearningProgress_pkey" PRIMARY KEY ("userId"),
  CONSTRAINT "UserLearningProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "UserLearningProgress_totalXp_currentStreak_idx" ON "UserLearningProgress"("totalXp", "currentStreak");

CREATE TABLE "UserStreakDate" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "isoDate" VARCHAR(10) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserStreakDate_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "UserStreakDate_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "UserStreakDate_userId_isoDate_key" ON "UserStreakDate"("userId", "isoDate");

CREATE TABLE "QuestionReviewSchedule" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "questionId" UUID NOT NULL,
  "easeFactor" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
  "intervalDays" INTEGER NOT NULL DEFAULT 1,
  "repetitions" INTEGER NOT NULL DEFAULT 0,
  "masteryScore" INTEGER NOT NULL DEFAULT 0,
  "lastAnsweredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "nextReviewAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "QuestionReviewSchedule_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "QuestionReviewSchedule_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "QuestionReviewSchedule_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "QuestionReviewSchedule_userId_questionId_key" ON "QuestionReviewSchedule"("userId", "questionId");
CREATE INDEX "QuestionReviewSchedule_userId_nextReviewAt_idx" ON "QuestionReviewSchedule"("userId", "nextReviewAt");

CREATE TABLE "GameSession" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "legacyId" VARCHAR(128),
  "userId" UUID NOT NULL,
  "mode" VARCHAR(40) NOT NULL,
  "totalQuestions" INTEGER NOT NULL DEFAULT 0,
  "correctAnswers" INTEGER NOT NULL DEFAULT 0,
  "durationSeconds" INTEGER NOT NULL DEFAULT 0,
  "xpAwarded" INTEGER NOT NULL DEFAULT 0,
  "coinsAwarded" INTEGER NOT NULL DEFAULT 0,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "GameSession_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "GameSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "GameSession_legacyId_key" ON "GameSession"("legacyId");
CREATE INDEX "GameSession_userId_startedAt_idx" ON "GameSession"("userId", "startedAt");

CREATE TABLE "GameAnswer" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "sessionId" UUID NOT NULL,
  "questionId" UUID NOT NULL,
  "isCorrect" BOOLEAN NOT NULL,
  "responseTimeMs" INTEGER NOT NULL DEFAULT 0,
  "selectedAnswer" JSONB,
  "answeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GameAnswer_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "GameAnswer_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "GameSession"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "GameAnswer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "GameAnswer_sessionId_idx" ON "GameAnswer"("sessionId");

-- Append-Only Ledgers, Gamification & Rewards
CREATE TABLE "CoinTransaction" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "legacyId" VARCHAR(128),
  "userId" UUID NOT NULL,
  "txType" "CoinTxType" NOT NULL,
  "amount" INTEGER NOT NULL,
  "balanceAfter" INTEGER NOT NULL,
  "referenceId" VARCHAR(180) NOT NULL,
  "description" VARCHAR(280) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoinTransaction_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CoinTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CoinTransaction_legacyId_key" ON "CoinTransaction"("legacyId");
CREATE UNIQUE INDEX "CoinTransaction_referenceId_key" ON "CoinTransaction"("referenceId");
CREATE INDEX "CoinTransaction_userId_createdAt_idx" ON "CoinTransaction"("userId", "createdAt");

CREATE TABLE "XpEventLedger" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "legacyId" VARCHAR(128),
  "userId" UUID NOT NULL,
  "sourceType" VARCHAR(60) NOT NULL,
  "amount" INTEGER NOT NULL,
  "referenceId" VARCHAR(180) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "XpEventLedger_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "XpEventLedger_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "XpEventLedger_legacyId_key" ON "XpEventLedger"("legacyId");
CREATE UNIQUE INDEX "XpEventLedger_referenceId_key" ON "XpEventLedger"("referenceId");

CREATE TABLE "BadgeDefinition" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "legacyId" VARCHAR(128),
  "code" VARCHAR(80) NOT NULL,
  "title" VARCHAR(140) NOT NULL,
  "description" TEXT NOT NULL,
  "criteria" JSONB NOT NULL,
  "iconKey" VARCHAR(80),
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BadgeDefinition_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BadgeDefinition_legacyId_key" ON "BadgeDefinition"("legacyId");
CREATE UNIQUE INDEX "BadgeDefinition_code_key" ON "BadgeDefinition"("code");

CREATE TABLE "UserAchievement" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "badgeId" UUID NOT NULL,
  "unlockedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserAchievement_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "UserAchievement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "UserAchievement_badgeId_fkey" FOREIGN KEY ("badgeId") REFERENCES "BadgeDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "UserAchievement_userId_badgeId_key" ON "UserAchievement"("userId", "badgeId");

CREATE TABLE "MissionDefinition" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "legacyId" VARCHAR(128),
  "code" VARCHAR(80) NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "cadence" VARCHAR(24) NOT NULL,
  "targetValue" INTEGER NOT NULL,
  "coinReward" INTEGER NOT NULL DEFAULT 0,
  "xpReward" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MissionDefinition_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "MissionDefinition_legacyId_key" ON "MissionDefinition"("legacyId");
CREATE UNIQUE INDEX "MissionDefinition_code_key" ON "MissionDefinition"("code");

CREATE TABLE "UserMissionClaim" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "missionId" UUID NOT NULL,
  "periodKey" VARCHAR(24) NOT NULL,
  "claimedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserMissionClaim_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "UserMissionClaim_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "UserMissionClaim_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "MissionDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "UserMissionClaim_userId_missionId_periodKey_key" ON "UserMissionClaim"("userId", "missionId", "periodKey");

CREATE TABLE "RewardCatalogItem" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "legacyId" VARCHAR(128),
  "title" VARCHAR(160) NOT NULL,
  "description" TEXT NOT NULL,
  "coinCost" INTEGER NOT NULL,
  "stockRemaining" INTEGER,
  "category" VARCHAR(60) NOT NULL,
  "imageUrl" VARCHAR(512),
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RewardCatalogItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RewardCatalogItem_legacyId_key" ON "RewardCatalogItem"("legacyId");
CREATE INDEX "RewardCatalogItem_isActive_coinCost_idx" ON "RewardCatalogItem"("isActive", "coinCost");

CREATE TABLE "RewardRedemption" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "rewardId" UUID NOT NULL,
  "coinCost" INTEGER NOT NULL,
  "referenceId" VARCHAR(180) NOT NULL,
  "status" "RedemptionStatus" NOT NULL DEFAULT 'PENDING_FULFILLMENT',
  "redeemedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "fulfilledAt" TIMESTAMP(3),
  CONSTRAINT "RewardRedemption_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RewardRedemption_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "RewardRedemption_rewardId_fkey" FOREIGN KEY ("rewardId") REFERENCES "RewardCatalogItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "RewardRedemption_referenceId_key" ON "RewardRedemption"("referenceId");
CREATE INDEX "RewardRedemption_userId_redeemedAt_idx" ON "RewardRedemption"("userId", "redeemedAt");

-- Competitions, Duels, Teams, Leagues, Campaigns & Notifications
CREATE TABLE "Competition" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "legacyId" VARCHAR(128),
  "title" VARCHAR(200) NOT NULL,
  "description" TEXT NOT NULL,
  "status" "CompetitionStatus" NOT NULL DEFAULT 'draft',
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "prizePool" INTEGER NOT NULL DEFAULT 0,
  "rules" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Competition_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Competition_legacyId_key" ON "Competition"("legacyId");
CREATE INDEX "Competition_status_startsAt_endsAt_idx" ON "Competition"("status", "startsAt", "endsAt");

CREATE TABLE "CompetitionParticipant" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "competitionId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "score" INTEGER NOT NULL DEFAULT 0,
  "rank" INTEGER,
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CompetitionParticipant_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CompetitionParticipant_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CompetitionParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CompetitionParticipant_competitionId_userId_key" ON "CompetitionParticipant"("competitionId", "userId");

CREATE TABLE "Duel" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "legacyId" VARCHAR(128),
  "challengerUserId" UUID NOT NULL,
  "opponentUserId" UUID NOT NULL,
  "status" "DuelStatus" NOT NULL DEFAULT 'pending',
  "challengerScore" INTEGER NOT NULL DEFAULT 0,
  "opponentScore" INTEGER NOT NULL DEFAULT 0,
  "winnerUserId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "Duel_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Duel_challengerUserId_fkey" FOREIGN KEY ("challengerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Duel_opponentUserId_fkey" FOREIGN KEY ("opponentUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Duel_legacyId_key" ON "Duel"("legacyId");

CREATE TABLE "Team" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "legacyId" VARCHAR(128),
  "name" VARCHAR(120) NOT NULL,
  "department" VARCHAR(120),
  "totalPoints" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Team_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Team_legacyId_key" ON "Team"("legacyId");
CREATE UNIQUE INDEX "Team_name_key" ON "Team"("name");

CREATE TABLE "TeamMember" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "teamId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "role" VARCHAR(40) NOT NULL DEFAULT 'member',
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TeamMember_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TeamMember_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TeamMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "TeamMember_teamId_userId_key" ON "TeamMember"("teamId", "userId");

CREATE TABLE "LeagueSeason" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "legacyId" VARCHAR(128),
  "title" VARCHAR(160) NOT NULL,
  "tier" VARCHAR(60) NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LeagueSeason_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LeagueSeason_legacyId_key" ON "LeagueSeason"("legacyId");

CREATE TABLE "LeagueMember" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "seasonId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "points" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "LeagueMember_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "LeagueMember_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "LeagueSeason"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "LeagueMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "LeagueMember_seasonId_userId_key" ON "LeagueMember"("seasonId", "userId");

CREATE TABLE "Campaign" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "legacyId" VARCHAR(128),
  "title" VARCHAR(200) NOT NULL,
  "description" TEXT NOT NULL,
  "bannerUrl" VARCHAR(512),
  "bonusRules" JSONB,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Campaign_legacyId_key" ON "Campaign"("legacyId");

CREATE TABLE "Notification" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "referenceId" VARCHAR(180) NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "message" TEXT NOT NULL,
  "category" "NotificationCategory" NOT NULL DEFAULT 'system',
  "isRead" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Notification_referenceId_key" ON "Notification"("referenceId");
CREATE INDEX "Notification_userId_isRead_createdAt_idx" ON "Notification"("userId", "isRead", "createdAt");

-- QA, Pilot & Rollout
CREATE TABLE "FeedbackReport" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "legacyId" VARCHAR(128),
  "reporterUserId" UUID,
  "title" VARCHAR(160) NOT NULL,
  "description" TEXT NOT NULL,
  "severity" VARCHAR(32) NOT NULL,
  "moduleKey" VARCHAR(60) NOT NULL,
  "status" VARCHAR(32) NOT NULL DEFAULT 'new',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FeedbackReport_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FeedbackReport_reporterUserId_fkey" FOREIGN KEY ("reporterUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "FeedbackReport_legacyId_key" ON "FeedbackReport"("legacyId");

CREATE TABLE "UatScenario" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "scenarioCode" VARCHAR(60) NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "moduleKey" VARCHAR(60) NOT NULL,
  "status" VARCHAR(32) NOT NULL DEFAULT 'pending',
  "notes" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "UatScenario_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "UatScenario_scenarioCode_key" ON "UatScenario"("scenarioCode");

CREATE TABLE "PilotConfig" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" VARCHAR(160) NOT NULL,
  "status" VARCHAR(32) NOT NULL DEFAULT 'draft',
  "settings" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PilotConfig_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PilotReadinessCheck" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "configId" UUID NOT NULL,
  "checkKey" VARCHAR(80) NOT NULL,
  "title" VARCHAR(180) NOT NULL,
  "passed" BOOLEAN NOT NULL DEFAULT false,
  "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PilotReadinessCheck_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PilotReadinessCheck_configId_fkey" FOREIGN KEY ("configId") REFERENCES "PilotConfig"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PilotReadinessCheck_configId_checkKey_key" ON "PilotReadinessCheck"("configId", "checkKey");

CREATE TABLE "PilotParticipant" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "configId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "cohort" VARCHAR(60) NOT NULL,
  "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PilotParticipant_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PilotParticipant_configId_fkey" FOREIGN KEY ("configId") REFERENCES "PilotConfig"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "PilotParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PilotParticipant_configId_userId_key" ON "PilotParticipant"("configId", "userId");

CREATE TABLE "PilotAssessmentAttempt" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "phase" VARCHAR(32) NOT NULL,
  "score" DOUBLE PRECISION NOT NULL,
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PilotAssessmentAttempt_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PilotAssessmentAttempt_userId_phase_key" ON "PilotAssessmentAttempt"("userId", "phase");

CREATE TABLE "PilotSurveyResponse" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "anonymousId" VARCHAR(128) NOT NULL,
  "responses" JSONB NOT NULL,
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PilotSurveyResponse_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IssueTriageMeta" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "issueId" VARCHAR(128) NOT NULL,
  "priority" VARCHAR(24) NOT NULL,
  "owner" VARCHAR(120),
  "notes" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "IssueTriageMeta_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "IssueTriageMeta_issueId_key" ON "IssueTriageMeta"("issueId");

CREATE TABLE "ActualCostEntry" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "category" VARCHAR(80) NOT NULL,
  "amountIrr" BIGINT NOT NULL,
  "description" VARCHAR(240) NOT NULL,
  "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ActualCostEntry_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PilotRolloutDecision" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "decision" VARCHAR(40) NOT NULL,
  "rationale" TEXT NOT NULL,
  "decidedBy" UUID,
  "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PilotRolloutDecision_pkey" PRIMARY KEY ("id")
);

-- Audit, System Settings & Migration Reports
CREATE TABLE "ActivityLog" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "actorUserId" UUID,
  "action" VARCHAR(80) NOT NULL,
  "entityType" VARCHAR(60) NOT NULL,
  "entityId" VARCHAR(128) NOT NULL,
  "summary" TEXT NOT NULL,
  "requestId" VARCHAR(128),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ActivityLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "ActivityLog_entityType_entityId_createdAt_idx" ON "ActivityLog"("entityType", "entityId", "createdAt");

CREATE TABLE "SystemSetting" (
  "key" VARCHAR(120) NOT NULL,
  "value" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("key")
);

CREATE TABLE "MigrationReport" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "sourceSystem" VARCHAR(60) NOT NULL,
  "mode" "MigrationMode" NOT NULL,
  "status" "MigrationStatus" NOT NULL,
  "totalRead" INTEGER NOT NULL DEFAULT 0,
  "totalInserted" INTEGER NOT NULL DEFAULT 0,
  "totalUpdated" INTEGER NOT NULL DEFAULT 0,
  "totalSkipped" INTEGER NOT NULL DEFAULT 0,
  "totalFailed" INTEGER NOT NULL DEFAULT 0,
  "checksumSha256" VARCHAR(64),
  "details" JSONB,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "MigrationReport_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "MigrationReport_status_startedAt_idx" ON "MigrationReport"("status", "startedAt");
