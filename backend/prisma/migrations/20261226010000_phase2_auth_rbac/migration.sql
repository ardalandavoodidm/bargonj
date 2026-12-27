-- BARGONJ Phase 2 Migration: Standalone Auth, Sessions, 2FA, Org Scope & 6-Role RBAC
-- Non-destructive incremental migration on top of 20261226000000_init_bargonj

-- 1. Expand UserRole enum (rename legacy 'admin' -> 'super_admin' safely)
ALTER TYPE "UserRole" RENAME VALUE 'admin' TO 'super_admin';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'org_admin';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'approver';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'training_manager';

-- 2. EmploymentStatus enum
CREATE TYPE "EmploymentStatus" AS ENUM ('active', 'on_leave', 'suspended', 'terminated');

-- 3. Organizational Scope Hierarchy
CREATE TABLE "Company" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(40) NOT NULL,
  "nameFa" VARCHAR(160) NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Company_code_key" ON "Company"("code");

CREATE TABLE "Branch" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "companyId" UUID NOT NULL,
  "code" VARCHAR(40) NOT NULL,
  "nameFa" VARCHAR(160) NOT NULL,
  "city" VARCHAR(80),
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Branch_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Branch_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Branch_code_key" ON "Branch"("code");
CREATE INDEX "Branch_companyId_isActive_idx" ON "Branch"("companyId", "isActive");

CREATE TABLE "OrgUnit" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "branchId" UUID NOT NULL,
  "code" VARCHAR(40) NOT NULL,
  "nameFa" VARCHAR(160) NOT NULL,
  "departmentCode" VARCHAR(60) NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OrgUnit_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OrgUnit_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "OrgUnit_code_key" ON "OrgUnit"("code");
CREATE INDEX "OrgUnit_branchId_departmentCode_idx" ON "OrgUnit"("branchId", "departmentCode");

-- 4. Upgrade User table with unique employeeCode, employment status & org scope FKs
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "employeeCode" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "companyId" UUID,
  ADD COLUMN IF NOT EXISTS "branchId" UUID,
  ADD COLUMN IF NOT EXISTS "unitId" UUID,
  ADD COLUMN IF NOT EXISTS "employmentStatus" "EmploymentStatus" NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "deactivatedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deactivatedByUserId" UUID;

CREATE UNIQUE INDEX IF NOT EXISTS "User_employeeCode_key" ON "User"("employeeCode");
CREATE INDEX IF NOT EXISTS "User_role_isActive_employmentStatus_idx" ON "User"("role", "isActive", "employmentStatus");
CREATE INDEX IF NOT EXISTS "User_companyId_branchId_unitId_department_idx" ON "User"("companyId", "branchId", "unitId", "department");

ALTER TABLE "User"
  ADD CONSTRAINT "User_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "User_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "User_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "OrgUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Copy existing employeeCode values from UserPrivateInfo if present
UPDATE "User" u
SET "employeeCode" = p."employeeCode"
FROM "UserPrivateInfo" p
WHERE u."id" = p."userId" AND u."employeeCode" IS NULL AND p."employeeCode" IS NOT NULL;

-- 5. Upgrade UserPrivateInfo with lockout & TOTP 2FA columns
ALTER TABLE "UserPrivateInfo"
  DROP COLUMN IF EXISTS "employeeCode",
  ADD COLUMN IF NOT EXISTS "passwordUpdatedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "lockedUntil" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "totpSecretEncrypted" VARCHAR(512),
  ADD COLUMN IF NOT EXISTS "totpEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "totpRecoveryCodesHash" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "lastLoginAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastLoginIp" VARCHAR(64);

-- 6. Server-side rotating sessions
CREATE TABLE "UserSession" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "familyId" UUID NOT NULL,
  "refreshTokenHash" VARCHAR(64) NOT NULL,
  "userAgent" VARCHAR(300),
  "ipAddress" VARCHAR(64),
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "lastRotatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  "revokeReason" VARCHAR(120),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserSession_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "UserSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "UserSession_refreshTokenHash_key" ON "UserSession"("refreshTokenHash");
CREATE INDEX "UserSession_userId_revokedAt_expiresAt_idx" ON "UserSession"("userId", "revokedAt", "expiresAt");
CREATE INDEX "UserSession_familyId_idx" ON "UserSession"("familyId");

-- 7. Single-use hashed password reset tokens
CREATE TABLE "PasswordResetToken" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "tokenHash" VARCHAR(64) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PasswordResetToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash");
CREATE INDEX "PasswordResetToken_userId_expiresAt_idx" ON "PasswordResetToken"("userId", "expiresAt");

-- 8. Organization-only employee invitations (prevents unauthorized self-registration)
CREATE TABLE "EmployeeInvite" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "email" VARCHAR(254) NOT NULL,
  "employeeCode" VARCHAR(64) NOT NULL,
  "displayName" VARCHAR(160) NOT NULL,
  "role" "UserRole" NOT NULL DEFAULT 'employee',
  "companyId" UUID,
  "branchId" UUID,
  "unitId" UUID,
  "department" VARCHAR(120) NOT NULL DEFAULT 'general',
  "tokenHash" VARCHAR(64) NOT NULL,
  "invitedByUserId" UUID NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "acceptedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmployeeInvite_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "EmployeeInvite_tokenHash_key" ON "EmployeeInvite"("tokenHash");
CREATE INDEX "EmployeeInvite_email_acceptedAt_idx" ON "EmployeeInvite"("email", "acceptedAt");
CREATE INDEX "EmployeeInvite_employeeCode_idx" ON "EmployeeInvite"("employeeCode");

-- 9. Pluggable SSO Identities (SAML/OIDC future readiness)
CREATE TABLE "SsoIdentity" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "provider" VARCHAR(60) NOT NULL,
  "subjectId" VARCHAR(255) NOT NULL,
  "email" VARCHAR(254),
  "linkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SsoIdentity_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SsoIdentity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "SsoIdentity_provider_subjectId_key" ON "SsoIdentity"("provider", "subjectId");
CREATE INDEX "SsoIdentity_userId_idx" ON "SsoIdentity"("userId");
