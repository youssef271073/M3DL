-- Sprint 17.10.3 — Add chat notification sound preferences
-- Additive only: no data deletion, existing preferences remain valid.
-- Existing users receive safe defaults via column defaults.

ALTER TABLE "NotificationPreference" ADD COLUMN "chatSoundEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "NotificationPreference" ADD COLUMN "chatSoundVolume" DOUBLE PRECISION NOT NULL DEFAULT 0.7;
ALTER TABLE "NotificationPreference" ADD COLUMN "chatSoundId" TEXT NOT NULL DEFAULT 'default';