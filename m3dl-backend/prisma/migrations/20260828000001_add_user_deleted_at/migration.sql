-- AlterTable
-- Fix #8: explicit soft-delete flag on User (previously applied via `db push`;
-- recorded as a proper migration for production rollouts).
ALTER TABLE "User" ADD COLUMN "deletedAt" TIMESTAMP(3);