-- AlterTable: Add owner approval fields to User
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "ownerApproved" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "ownerApprovedAt" TIMESTAMP(3);