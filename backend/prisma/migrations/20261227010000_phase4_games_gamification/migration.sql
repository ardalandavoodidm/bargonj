-- Phase 4 of 8: Server-Authoritative Game Engine, Versioned Scoring Rules,
-- Immutable Wallet & XP Ledgers, Redemption Workflow, and Reconciliation Reports.
-- Additive migration preserving all Phase 1, 2, and 3 data.

-- 1. Enum Extensions
ALTER TYPE "QuestionType" ADD VALUE IF NOT EXISTS 'select_all';
ALTER TYPE "QuestionType" ADD VALUE IF NOT EXISTS 'matching';
ALTER TYPE "QuestionType" ADD VALUE IF NOT EXISTS 'fill_blank';

ALTER TYPE "CoinTxType" ADD VALUE IF NOT EXISTS 'REDEMPTION_REFUND';

ALTER TYPE "RedemptionStatus" ADD VALUE IF NOT EXISTS 'APPROVED';
ALTER TYPE "RedemptionStatus" ADD VALUE IF NOT EXISTS 'REJECTED';

DO $$ BEGIN
  CREATE TYPE "GameSessionStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'EXPIRED', 'ABANDONED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 2. Database-level non-negative balance & XP guards
DO $$ BEGIN
  ALTER TABLE "UserLearningProgress"
    ADD CONSTRAINT "chk_user_progress_non_negative_coin_balance" CHECK ("coinBalance" >= 0);
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "UserLearningProgress"
    ADD CONSTRAINT "chk_user_progress_non_negative_xp" CHECK ("totalXp" >= 0);
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "RewardCatalogItem"
    ADD CONSTRAINT "chk_reward_non_negative_stock" CHECK ("stockRemaining" IS NULL OR "stockRemaining" >= 0);
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 3. Versioned Scoring Rules Table
CREATE TABLE IF NOT EXISTS "ScoringRuleVersion" (
  "id" UUID PRIMARY KEY,
  "versionNumber" INTEGER NOT NULL UNIQUE,
  "label" VARCHAR(120) NOT NULL,
  "rules" JSONB NOT NULL,
  "realRewardsEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
  "isActive" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdByUserId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "ScoringRuleVersion_isActive_versionNumber_idx"
  ON "ScoringRuleVersion"("isActive", "versionNumber");

-- 4. Extend GameSession for server-authoritative lifecycle & idempotency
ALTER TABLE "GameSession"
  ADD COLUMN IF NOT EXISTS "companyId" UUID REFERENCES "Company"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "scoringRuleVersionId" UUID REFERENCES "ScoringRuleVersion"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "idempotencyKey" VARCHAR(160),
  ADD COLUMN IF NOT EXISTS "dailyChallengeKey" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "status" "GameSessionStatus" NOT NULL DEFAULT 'IN_PROGRESS',
  ADD COLUMN IF NOT EXISTS "configSnapshot" JSONB,
  ADD COLUMN IF NOT EXISTS "timeLimitPerQuestionSec" INTEGER,
  ADD COLUMN IF NOT EXISTS "accuracyPercent" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "basePointsTotal" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "speedBonusTotal" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "totalPoints" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "resultSnapshot" JSONB,
  ADD COLUMN IF NOT EXISTS "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "rewardGrantedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "GameSession_idempotencyKey_key"
  ON "GameSession"("idempotencyKey") WHERE "idempotencyKey" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "GameSession_userId_dailyChallengeKey_key"
  ON "GameSession"("userId", "dailyChallengeKey") WHERE "dailyChallengeKey" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "GameSession_userId_status_startedAt_idx"
  ON "GameSession"("userId", "status", "startedAt");
CREATE INDEX IF NOT EXISTS "GameSession_companyId_status_startedAt_idx"
  ON "GameSession"("companyId", "status", "startedAt");
CREATE INDEX IF NOT EXISTS "GameSession_expiresAt_status_idx"
  ON "GameSession"("expiresAt", "status");

-- 5. Server-side locked session question manifest
CREATE TABLE IF NOT EXISTS "GameSessionQuestion" (
  "id" UUID PRIMARY KEY,
  "sessionId" UUID NOT NULL REFERENCES "GameSession"("id") ON DELETE CASCADE,
  "questionId" UUID NOT NULL REFERENCES "Question"("id") ON DELETE RESTRICT,
  "questionVersion" INTEGER NOT NULL DEFAULT 1,
  "orderIndex" INTEGER NOT NULL,
  "questionSnapshot" JSONB NOT NULL,
  "servedAt" TIMESTAMP(3),
  "deadlineAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("sessionId", "questionId"),
  UNIQUE ("sessionId", "orderIndex")
);
CREATE INDEX IF NOT EXISTS "GameSessionQuestion_sessionId_orderIndex_idx"
  ON "GameSessionQuestion"("sessionId", "orderIndex");

-- 6. Extend GameAnswer with server grading metadata & unique per session/question
ALTER TABLE "GameAnswer"
  ADD COLUMN IF NOT EXISTS "questionVersion" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "idempotencyKey" VARCHAR(160),
  ADD COLUMN IF NOT EXISTS "timedOut" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS "basePoints" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "speedBonus" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "earnedPoints" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "selectedAnswerSummary" TEXT,
  ADD COLUMN IF NOT EXISTS "correctAnswerSummary" TEXT,
  ADD COLUMN IF NOT EXISTS "statementFeedback" JSONB;

DO $$ BEGIN
  ALTER TABLE "GameAnswer"
    ADD CONSTRAINT "GameAnswer_sessionId_questionId_key" UNIQUE ("sessionId", "questionId");
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 7. Extend immutable CoinTransaction & XpEventLedger
ALTER TABLE "CoinTransaction"
  ADD COLUMN IF NOT EXISTS "direction" VARCHAR(12) NOT NULL DEFAULT 'credit',
  ADD COLUMN IF NOT EXISTS "ruleVersionId" UUID REFERENCES "ScoringRuleVersion"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "actorUserId" UUID,
  ADD COLUMN IF NOT EXISTS "metadata" JSONB;

CREATE INDEX IF NOT EXISTS "CoinTransaction_txType_createdAt_idx"
  ON "CoinTransaction"("txType", "createdAt");

ALTER TABLE "XpEventLedger"
  ADD COLUMN IF NOT EXISTS "ruleVersionId" UUID REFERENCES "ScoringRuleVersion"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "description" VARCHAR(280);

-- 8. Enforce Append-Only Immutability at Database Layer (PostgreSQL Trigger)
CREATE OR REPLACE FUNCTION prevent_ledger_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Ledger table % is strictly append-only; % is prohibited.', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "trg_coin_tx_immutable" ON "CoinTransaction";
CREATE TRIGGER "trg_coin_tx_immutable"
  BEFORE UPDATE OR DELETE ON "CoinTransaction"
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();

DROP TRIGGER IF EXISTS "trg_xp_ledger_immutable" ON "XpEventLedger";
CREATE TRIGGER "trg_xp_ledger_immutable"
  BEFORE UPDATE OR DELETE ON "XpEventLedger"
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();

-- 9. Extend RewardCatalogItem & RewardRedemption workflow
ALTER TABLE "RewardCatalogItem"
  ADD COLUMN IF NOT EXISTS "companyId" UUID REFERENCES "Company"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "isRealReward" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS "singleClaim" BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS "RewardCatalogItem_isActive_isRealReward_coinCost_idx"
  ON "RewardCatalogItem"("isActive", "isRealReward", "coinCost");

ALTER TABLE "RewardRedemption"
  ADD COLUMN IF NOT EXISTS "refundReferenceId" VARCHAR(180),
  ADD COLUMN IF NOT EXISTS "approvedByUserId" UUID,
  ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "rejectedByUserId" UUID,
  ADD COLUMN IF NOT EXISTS "rejectedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "rejectionReason" VARCHAR(400),
  ADD COLUMN IF NOT EXISTS "fulfilledByUserId" UUID,
  ADD COLUMN IF NOT EXISTS "fulfillmentNote" VARCHAR(400),
  ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE UNIQUE INDEX IF NOT EXISTS "RewardRedemption_refundReferenceId_key"
  ON "RewardRedemption"("refundReferenceId") WHERE "refundReferenceId" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "RewardRedemption_status_redeemedAt_idx"
  ON "RewardRedemption"("status", "redeemedAt");

-- 10. Wallet Reconciliation Reports
CREATE TABLE IF NOT EXISTS "WalletReconciliationReport" (
  "id" UUID PRIMARY KEY,
  "executedByUserId" UUID NOT NULL,
  "usersScanned" INTEGER NOT NULL DEFAULT 0,
  "discrepanciesCnt" INTEGER NOT NULL DEFAULT 0,
  "status" VARCHAR(32) NOT NULL,
  "details" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "WalletReconciliationReport_status_createdAt_idx"
  ON "WalletReconciliationReport"("status", "createdAt");

-- 11. Seed initial active scoring rule version (real rewards disabled by default)
INSERT INTO "ScoringRuleVersion" ("id", "versionNumber", "label", "rules", "realRewardsEnabled", "isActive")
VALUES (
  '00000000-0000-4000-8000-000000000001',
  1,
  'BARGONJ Scoring Rules v1 (Default)',
  '{"correctPoints":100,"incorrectPoints":0,"maxSpeedBonus":20,"networkGraceSeconds":3,"timerSecondsByMode":{"quick_quiz":25,"correct_statements":35,"product_challenge":35,"daily_challenge":null,"smart_review":null},"coinsPerCorrectAnswer":8,"xpPerCorrectAnswer":15,"dailyChallengeRewardCoins":40,"dailyChallengeRewardXp":60,"accuracy90BonusCoins":15,"accuracy90BonusXp":25,"scheduledReviewBonusCoins":15,"scheduledReviewBonusXp":20,"streak7BonusCoins":50,"streak7BonusXp":100,"streak30BonusCoins":200,"streak30BonusXp":350,"levelThresholds":[0,300,750,1400,2300,3500,5000]}'::jsonb,
  FALSE,
  TRUE
)
ON CONFLICT ("versionNumber") DO NOTHING;
