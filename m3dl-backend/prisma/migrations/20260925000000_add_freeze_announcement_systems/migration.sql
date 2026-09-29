-- Sprint 18 — Freeze System + Announcement System
-- The local/dev database was synced with `prisma db push`; this file documents
-- the exact DDL for deployed environments (applied via psql / prisma migrate dev).

-- =====================================================================
-- SUBSCRIPTION FREEZE — full lifecycle + extra paid freeze
-- =====================================================================
ALTER TABLE "SubscriptionFreeze"
  ALTER COLUMN "frozenBy" DROP NOT NULL;

ALTER TABLE "SubscriptionFreeze"
  ADD COLUMN "requestedById" TEXT,
  ADD COLUMN "gymId" TEXT,
  ADD COLUMN "coachId" TEXT,
  ADD COLUMN "coachInformed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "approverId" TEXT,
  ADD COLUMN "approverRole" TEXT,
  ADD COLUMN "approverName" TEXT,
  ADD COLUMN "approvedAt" TIMESTAMP(3),
  ADD COLUMN "rejectedAt" TIMESTAMP(3),
  ADD COLUMN "rejectionReason" TEXT,
  ADD COLUMN "durationDays" INTEGER NOT NULL DEFAULT 14,
  ADD COLUMN "frozenAt" TIMESTAMP(3),
  ADD COLUMN "endsAt" TIMESTAMP(3),
  ADD COLUMN "preFreezeEndsAt" TIMESTAMP(3),
  ADD COLUMN "endedAt" TIMESTAMP(3),
  ADD COLUMN "endedNaturally" BOOLEAN,
  ADD COLUMN "unfrozenByUserId" TEXT,
  ADD COLUMN "isExtra" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "extraAmount" DOUBLE PRECISION NOT NULL DEFAULT 14,
  ADD COLUMN "extraStatus" TEXT,
  ADD COLUMN "extraPaymentRequestId" TEXT;

CREATE INDEX "SubscriptionFreeze_gymId_status_idx" ON "SubscriptionFreeze"("gymId", "status");
CREATE INDEX "SubscriptionFreeze_status_endsAt_idx" ON "SubscriptionFreeze"("status", "endsAt");
CREATE UNIQUE INDEX "SubscriptionFreeze_extraPaymentRequestId_key" ON "SubscriptionFreeze"("extraPaymentRequestId");
CREATE INDEX "SubscriptionFreeze_coachId_idx" ON "SubscriptionFreeze"("coachId");

ALTER TABLE "SubscriptionFreeze"
  ADD CONSTRAINT "SubscriptionFreeze_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SubscriptionFreeze"
  ADD CONSTRAINT "SubscriptionFreeze_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "CoachProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SubscriptionFreeze"
  ADD CONSTRAINT "SubscriptionFreeze_extraPaymentRequestId_fkey" FOREIGN KEY ("extraPaymentRequestId") REFERENCES "PaymentRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- =====================================================================
-- ANNOUNCEMENT — targeting + lifecycle columns
-- =====================================================================
ALTER TABLE "Announcement"
  ADD COLUMN "gymId" TEXT,
  ADD COLUMN "targetRole" TEXT,
  ADD COLUMN "scheduledAt" TIMESTAMP(3),
  ADD COLUMN "expiresAt" TIMESTAMP(3),
  ADD COLUMN "isDeleted" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "Announcement_gymId_isActive_isDeleted_idx" ON "Announcement"("gymId", "isActive", "isDeleted");
CREATE INDEX "Announcement_isDeleted_isActive_scheduledAt_idx" ON "Announcement"("isDeleted", "isActive", "scheduledAt");
CREATE INDEX "Announcement_expiresAt_idx" ON "Announcement"("expiresAt");

ALTER TABLE "Announcement"
  ADD CONSTRAINT "Announcement_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- =====================================================================
-- ANNOUNCEMENT READ — per-user read state
-- =====================================================================
CREATE TABLE "AnnouncementRead" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "announcementId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "AnnouncementRead_announcementId_userId_key" ON "AnnouncementRead"("announcementId", "userId");
CREATE INDEX "AnnouncementRead_userId_readAt_idx" ON "AnnouncementRead"("userId", "readAt");

ALTER TABLE "AnnouncementRead"
  ADD CONSTRAINT "AnnouncementRead_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "Announcement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnnouncementRead"
  ADD CONSTRAINT "AnnouncementRead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;