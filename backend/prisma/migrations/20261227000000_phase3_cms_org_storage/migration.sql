-- BARGONJ Phase 3 Migration: Multi-Tenant Organization Hierarchy,
-- Content Governance Workflow, Independent File Storage & Bulk Import/Export.
-- Safe, additive migration preserving all Phase 1 & Phase 2 records.

-- 1. Extend ContentStatus enum for strict approval workflow
ALTER TYPE "ContentStatus" ADD VALUE IF NOT EXISTS 'NeedsRevision';
ALTER TYPE "ContentStatus" ADD VALUE IF NOT EXISTS 'Approved';

-- 2. Storage & Import/Export enums
DO $$ BEGIN
  CREATE TYPE "StorageDriverType" AS ENUM ('local_vps', 's3_compatible');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "MediaVisibility" AS ENUM ('public_tenant', 'confidential');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "MediaKind" AS ENUM ('image', 'video', 'document', 'spreadsheet');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ImportExportType" AS ENUM ('import', 'export');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ImportExportFormat" AS ENUM ('csv', 'xlsx');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ImportExportStatus" AS ENUM ('pending', 'completed', 'completed_with_errors', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3. Extend Company & create full Organizational Structure
ALTER TABLE "Company"
  ADD COLUMN IF NOT EXISTS "slug" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "nameEn" VARCHAR(160),
  ADD COLUMN IF NOT EXISTS "domain" VARCHAR(160),
  ADD COLUMN IF NOT EXISTS "logoUrl" VARCHAR(512);
CREATE UNIQUE INDEX IF NOT EXISTS "Company_slug_key" ON "Company"("slug");
CREATE INDEX IF NOT EXISTS "Company_isActive_code_idx" ON "Company"("isActive", "code");

CREATE TABLE IF NOT EXISTS "Brand" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "companyId" UUID NOT NULL REFERENCES "Company"("id") ON DELETE CASCADE,
  "code" VARCHAR(40) NOT NULL,
  "nameFa" VARCHAR(160) NOT NULL,
  "nameEn" VARCHAR(160),
  "description" TEXT,
  "logoUrl" VARCHAR(512),
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Brand_companyId_code_key" UNIQUE ("companyId", "code")
);
CREATE INDEX IF NOT EXISTS "Brand_companyId_isActive_idx" ON "Brand"("companyId", "isActive");

CREATE TABLE IF NOT EXISTS "Region" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "companyId" UUID NOT NULL REFERENCES "Company"("id") ON DELETE CASCADE,
  "code" VARCHAR(40) NOT NULL,
  "nameFa" VARCHAR(160) NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Region_companyId_code_key" UNIQUE ("companyId", "code")
);
CREATE INDEX IF NOT EXISTS "Region_companyId_isActive_idx" ON "Region"("companyId", "isActive");

ALTER TABLE "Branch"
  ADD COLUMN IF NOT EXISTS "regionId" UUID REFERENCES "Region"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "Branch_regionId_idx" ON "Branch"("regionId");

CREATE TABLE IF NOT EXISTS "Department" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "companyId" UUID NOT NULL REFERENCES "Company"("id") ON DELETE CASCADE,
  "parentId" UUID REFERENCES "Department"("id") ON DELETE SET NULL,
  "code" VARCHAR(60) NOT NULL,
  "nameFa" VARCHAR(160) NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Department_companyId_code_key" UNIQUE ("companyId", "code")
);
CREATE INDEX IF NOT EXISTS "Department_companyId_isActive_idx" ON "Department"("companyId", "isActive");

ALTER TABLE "OrgUnit"
  ADD COLUMN IF NOT EXISTS "companyId" UUID REFERENCES "Company"("id") ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS "departmentId" UUID REFERENCES "Department"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "OrgUnit_companyId_isActive_idx" ON "OrgUnit"("companyId", "isActive");

CREATE TABLE IF NOT EXISTS "JobPosition" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "companyId" UUID NOT NULL REFERENCES "Company"("id") ON DELETE CASCADE,
  "departmentId" UUID REFERENCES "Department"("id") ON DELETE SET NULL,
  "code" VARCHAR(40) NOT NULL,
  "titleFa" VARCHAR(160) NOT NULL,
  "levelRank" INTEGER NOT NULL DEFAULT 1,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "JobPosition_companyId_code_key" UNIQUE ("companyId", "code")
);
CREATE INDEX IF NOT EXISTS "JobPosition_companyId_isActive_idx" ON "JobPosition"("companyId", "isActive");

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "positionId" UUID REFERENCES "JobPosition"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "managerUserId" UUID REFERENCES "User"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "User_managerUserId_idx" ON "User"("managerUserId");

CREATE TABLE IF NOT EXISTS "EmployeeTransferHistory" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "companyId" UUID REFERENCES "Company"("id") ON DELETE SET NULL,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "fromCompanyId" UUID,
  "toCompanyId" UUID,
  "fromBranchId" UUID,
  "toBranchId" UUID,
  "fromUnitId" UUID,
  "toUnitId" UUID,
  "fromDepartment" VARCHAR(120),
  "toDepartment" VARCHAR(120),
  "fromPositionId" UUID,
  "toPositionId" UUID,
  "fromManagerId" UUID,
  "toManagerId" UUID,
  "reason" VARCHAR(400),
  "effectiveDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "recordedByUserId" UUID NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "EmployeeTransferHistory_userId_effectiveDate_idx"
  ON "EmployeeTransferHistory"("userId", "effectiveDate");
CREATE INDEX IF NOT EXISTS "EmployeeTransferHistory_companyId_createdAt_idx"
  ON "EmployeeTransferHistory"("companyId", "createdAt");

-- 4. Independent Media Storage Tables
CREATE TABLE IF NOT EXISTS "MediaAsset" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "companyId" UUID REFERENCES "Company"("id") ON DELETE CASCADE,
  "ownerUserId" UUID REFERENCES "User"("id") ON DELETE SET NULL,
  "storageDriver" "StorageDriverType" NOT NULL DEFAULT 'local_vps',
  "storageKey" VARCHAR(240) NOT NULL UNIQUE,
  "thumbnailKey" VARCHAR(240),
  "originalName" VARCHAR(255) NOT NULL,
  "mimeType" VARCHAR(120) NOT NULL,
  "detectedMime" VARCHAR(120) NOT NULL,
  "extension" VARCHAR(20) NOT NULL,
  "kind" "MediaKind" NOT NULL,
  "visibility" "MediaVisibility" NOT NULL DEFAULT 'public_tenant',
  "sizeBytes" INTEGER NOT NULL,
  "width" INTEGER,
  "height" INTEGER,
  "durationSeconds" INTEGER,
  "sha256Checksum" VARCHAR(64) NOT NULL,
  "isOptimizedWebp" BOOLEAN NOT NULL DEFAULT false,
  "folder" VARCHAR(60) NOT NULL DEFAULT 'general',
  "referenceCount" INTEGER NOT NULL DEFAULT 0,
  "lastUsedAt" TIMESTAMP(3),
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "MediaAsset_companyId_kind_deletedAt_createdAt_idx"
  ON "MediaAsset"("companyId", "kind", "deletedAt", "createdAt");
CREATE INDEX IF NOT EXISTS "MediaAsset_companyId_referenceCount_deletedAt_idx"
  ON "MediaAsset"("companyId", "referenceCount", "deletedAt");
CREATE INDEX IF NOT EXISTS "MediaAsset_visibility_deletedAt_idx"
  ON "MediaAsset"("visibility", "deletedAt");

CREATE TABLE IF NOT EXISTS "MediaReference" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "assetId" UUID NOT NULL REFERENCES "MediaAsset"("id") ON DELETE CASCADE,
  "entityType" VARCHAR(40) NOT NULL,
  "entityId" UUID NOT NULL,
  "fieldName" VARCHAR(60) NOT NULL DEFAULT 'mediaUrl',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MediaReference_assetId_entityType_entityId_fieldName_key"
    UNIQUE ("assetId", "entityType", "entityId", "fieldName")
);
CREATE INDEX IF NOT EXISTS "MediaReference_entityType_entityId_idx"
  ON "MediaReference"("entityType", "entityId");

-- 5. Multi-tenant & governance fields on CMS models
ALTER TABLE "ProductCategory"
  ADD COLUMN IF NOT EXISTS "companyId" UUID REFERENCES "Company"("id") ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS "imageUrl" VARCHAR(512),
  ADD COLUMN IF NOT EXISTS "versionNumber" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "updatedByUserId" UUID;
ALTER TABLE "ProductCategory" DROP CONSTRAINT IF EXISTS "ProductCategory_slug_key";
CREATE UNIQUE INDEX IF NOT EXISTS "ProductCategory_companyId_slug_key"
  ON "ProductCategory"("companyId", "slug");
CREATE INDEX IF NOT EXISTS "ProductCategory_companyId_isActive_sortOrder_idx"
  ON "ProductCategory"("companyId", "isActive", "sortOrder");

ALTER TABLE "Product"
  ADD COLUMN IF NOT EXISTS "companyId" UUID REFERENCES "Company"("id") ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS "brandId" UUID REFERENCES "Brand"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "shortDescription" VARCHAR(400),
  ADD COLUMN IF NOT EXISTS "features" JSONB,
  ADD COLUMN IF NOT EXISTS "ingredients" JSONB,
  ADD COLUMN IF NOT EXISTS "sellingPoints" JSONB,
  ADD COLUMN IF NOT EXISTS "storageConditions" VARCHAR(400),
  ADD COLUMN IF NOT EXISTS "servingSize" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "shelfLife" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "isNew" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "thumbnailUrl" VARCHAR(512),
  ADD COLUMN IF NOT EXISTS "mediaAssetId" UUID REFERENCES "MediaAsset"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "contentSource" VARCHAR(400),
  ADD COLUMN IF NOT EXISTS "reviewComment" TEXT,
  ADD COLUMN IF NOT EXISTS "needsResubmission" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "approvedByUserId" UUID,
  ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);
ALTER TABLE "Product" DROP CONSTRAINT IF EXISTS "Product_slug_key";
CREATE UNIQUE INDEX IF NOT EXISTS "Product_companyId_slug_key" ON "Product"("companyId", "slug");
CREATE INDEX IF NOT EXISTS "Product_companyId_contentStatus_isArchived_updatedAt_idx"
  ON "Product"("companyId", "contentStatus", "isArchived", "updatedAt");
CREATE INDEX IF NOT EXISTS "Product_brandId_idx" ON "Product"("brandId");

ALTER TABLE "Question"
  ADD COLUMN IF NOT EXISTS "companyId" UUID REFERENCES "Company"("id") ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS "educationalObjective" VARCHAR(400),
  ADD COLUMN IF NOT EXISTS "contentSource" VARCHAR(400),
  ADD COLUMN IF NOT EXISTS "sourceVerified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "reviewComment" TEXT,
  ADD COLUMN IF NOT EXISTS "needsResubmission" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "approvedByUserId" UUID,
  ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);
-- Protect referential integrity: block deleting a Product referenced by Questions
ALTER TABLE "Question" DROP CONSTRAINT IF EXISTS "Question_productId_fkey";
ALTER TABLE "Question"
  ADD CONSTRAINT "Question_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "Question_companyId_contentStatus_isArchived_updatedAt_idx"
  ON "Question"("companyId", "contentStatus", "isArchived", "updatedAt");

ALTER TABLE "LearningMaterial"
  ADD COLUMN IF NOT EXISTS "companyId" UUID REFERENCES "Company"("id") ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS "learningObjectives" JSONB,
  ADD COLUMN IF NOT EXISTS "mediaAssetId" UUID REFERENCES "MediaAsset"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "contentSource" VARCHAR(400),
  ADD COLUMN IF NOT EXISTS "sourceVerified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "reviewComment" TEXT,
  ADD COLUMN IF NOT EXISTS "needsResubmission" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "approvedByUserId" UUID,
  ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "publishedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "LearningMaterial_companyId_contentStatus_isArchived_idx"
  ON "LearningMaterial"("companyId", "contentStatus", "isArchived");

ALTER TABLE "LearningPath"
  ADD COLUMN IF NOT EXISTS "companyId" UUID REFERENCES "Company"("id") ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS "contentSource" VARCHAR(400),
  ADD COLUMN IF NOT EXISTS "sourceVerified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "reviewComment" TEXT,
  ADD COLUMN IF NOT EXISTS "versionNumber" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "createdByUserId" UUID,
  ADD COLUMN IF NOT EXISTS "updatedByUserId" UUID,
  ADD COLUMN IF NOT EXISTS "approvedByUserId" UUID,
  ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "publishedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "LearningPath_companyId_status_department_idx"
  ON "LearningPath"("companyId", "status", "department");

ALTER TABLE "ContentVersion"
  ADD COLUMN IF NOT EXISTS "companyId" UUID REFERENCES "Company"("id") ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS "learningPathId" UUID REFERENCES "LearningPath"("id") ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS "statusBefore" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "statusAfter" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "restoredFromVersion" INTEGER,
  ADD COLUMN IF NOT EXISTS "contentSource" VARCHAR(400),
  ADD COLUMN IF NOT EXISTS "sourceVerified" BOOLEAN;
CREATE INDEX IF NOT EXISTS "ContentVersion_companyId_entityType_entityId_createdAt_idx"
  ON "ContentVersion"("companyId", "entityType", "entityId", "createdAt");

-- 6. Bulk Import / Export Jobs
CREATE TABLE IF NOT EXISTS "ImportExportJob" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "companyId" UUID REFERENCES "Company"("id") ON DELETE CASCADE,
  "actorUserId" UUID NOT NULL,
  "jobType" "ImportExportType" NOT NULL,
  "format" "ImportExportFormat" NOT NULL,
  "entityType" VARCHAR(40) NOT NULL,
  "status" "ImportExportStatus" NOT NULL DEFAULT 'pending',
  "totalRows" INTEGER NOT NULL DEFAULT 0,
  "successRows" INTEGER NOT NULL DEFAULT 0,
  "errorRows" INTEGER NOT NULL DEFAULT 0,
  "errorReport" JSONB,
  "mediaAssetId" UUID REFERENCES "MediaAsset"("id") ON DELETE SET NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3)
);
CREATE INDEX IF NOT EXISTS "ImportExportJob_companyId_jobType_createdAt_idx"
  ON "ImportExportJob"("companyId", "jobType", "createdAt");
CREATE INDEX IF NOT EXISTS "ImportExportJob_actorUserId_createdAt_idx"
  ON "ImportExportJob"("actorUserId", "createdAt");

-- 7. Tenant-scoped ActivityLog & SystemSetting
ALTER TABLE "ActivityLog"
  ADD COLUMN IF NOT EXISTS "companyId" UUID REFERENCES "Company"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "beforeSnapshot" JSONB,
  ADD COLUMN IF NOT EXISTS "afterSnapshot" JSONB;
CREATE INDEX IF NOT EXISTS "ActivityLog_companyId_createdAt_idx"
  ON "ActivityLog"("companyId", "createdAt");

ALTER TABLE "SystemSetting"
  ADD COLUMN IF NOT EXISTS "id" UUID DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS "companyId" UUID REFERENCES "Company"("id") ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS "scopeKey" VARCHAR(180),
  ADD COLUMN IF NOT EXISTS "description" VARCHAR(300),
  ADD COLUMN IF NOT EXISTS "updatedByUserId" UUID;
UPDATE "SystemSetting" SET "scopeKey" = COALESCE("companyId"::text, 'global') || ':' || "key"
  WHERE "scopeKey" IS NULL;
ALTER TABLE "SystemSetting" ALTER COLUMN "scopeKey" SET NOT NULL;
ALTER TABLE "SystemSetting" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "SystemSetting" DROP CONSTRAINT IF EXISTS "SystemSetting_pkey";
ALTER TABLE "SystemSetting" ADD CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("id");
CREATE UNIQUE INDEX IF NOT EXISTS "SystemSetting_scopeKey_key" ON "SystemSetting"("scopeKey");
CREATE UNIQUE INDEX IF NOT EXISTS "SystemSetting_companyId_key_key" ON "SystemSetting"("companyId", "key");
CREATE INDEX IF NOT EXISTS "SystemSetting_companyId_key_idx" ON "SystemSetting"("companyId", "key");
