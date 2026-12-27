-- Phase 11: User Lifecycle, Organizational Registration Requests, Onboarding, and Support Ticket Responses

ALTER TYPE "EmploymentStatus" ADD VALUE IF NOT EXISTS 'pending_review';
ALTER TYPE "EmploymentStatus" ADD VALUE IF NOT EXISTS 'inactive';

DO $$
BEGIN
  CREATE TYPE "RegistrationRequestStatus" AS ENUM ('pending_review', 'approved', 'rejected');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "onboardingCompletedAt" TIMESTAMP(3);

ALTER TABLE "FeedbackReport"
  ADD COLUMN IF NOT EXISTS "adminResponse" TEXT;

CREATE TABLE IF NOT EXISTS "RegistrationRequest" (
  "id" UUID NOT NULL,
  "companyId" UUID,
  "email" VARCHAR(254) NOT NULL,
  "employeeCode" VARCHAR(64) NOT NULL,
  "displayName" VARCHAR(160) NOT NULL,
  "phone" VARCHAR(32),
  "department" VARCHAR(120) NOT NULL DEFAULT 'general',
  "jobTitle" VARCHAR(160),
  "branchId" UUID,
  "unitId" UUID,
  "status" "RegistrationRequestStatus" NOT NULL DEFAULT 'pending_review',
  "rejectionReason" VARCHAR(500),
  "reviewedByUserId" UUID,
  "reviewedAt" TIMESTAMP(3),
  "inviteId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RegistrationRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "RegistrationRequest_status_createdAt_idx" ON "RegistrationRequest"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "RegistrationRequest_companyId_status_idx" ON "RegistrationRequest"("companyId", "status");
CREATE INDEX IF NOT EXISTS "RegistrationRequest_email_idx" ON "RegistrationRequest"("email");
CREATE INDEX IF NOT EXISTS "RegistrationRequest_employeeCode_idx" ON "RegistrationRequest"("employeeCode");
