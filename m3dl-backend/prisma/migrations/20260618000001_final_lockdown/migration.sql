-- AlterTable: Add coach profile fields
ALTER TABLE "CoachProfile" ADD COLUMN IF NOT EXISTS "verifiedCoach" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CoachProfile" ADD COLUMN IF NOT EXISTS "featuredVolunteer" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CoachProfile" ADD COLUMN IF NOT EXISTS "maxTrainees" INTEGER NOT NULL DEFAULT 50;
ALTER TABLE "CoachProfile" ADD COLUMN IF NOT EXISTS "acceptingNewTrainees" BOOLEAN NOT NULL DEFAULT true;