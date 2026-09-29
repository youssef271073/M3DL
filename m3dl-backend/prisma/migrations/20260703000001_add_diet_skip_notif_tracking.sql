-- Migration: Add diet skip reasons and notification read tracking
-- Sprint 2.4: Diet Meal Skip Reasons
-- Sprint 2.8: Notification Read Tracking

-- ================= DIET SKIP REASONS =================
CREATE TABLE IF NOT EXISTS "DietMealSkip" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "traineeId" TEXT NOT NULL,
  "mealId" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "customReason" TEXT,
  "skippedAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DietMealSkip_traineeId_fkey" FOREIGN KEY ("traineeId") REFERENCES "TraineeProfile"("id") ON DELETE CASCADE,
  CONSTRAINT "DietMealSkip_mealId_fkey" FOREIGN KEY ("mealId") REFERENCES "DietMeal"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "DietMealSkip_traineeId_idx" ON "DietMealSkip"("traineeId");
CREATE INDEX IF NOT EXISTS "DietMealSkip_mealId_idx" ON "DietMealSkip"("mealId");
CREATE UNIQUE INDEX IF NOT EXISTS "DietMealSkip_traineeId_mealId_key" ON "DietMealSkip"("traineeId", "mealId");

-- ================= NOTIFICATION READ TRACKING =================
CREATE TABLE IF NOT EXISTS "NotificationRead" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "notificationId" TEXT NOT NULL,
  "readAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NotificationRead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE,
  CONSTRAINT "NotificationRead_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "NotificationBroadcast"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "NotificationRead_userId_idx" ON "NotificationRead"("userId");
CREATE INDEX IF NOT EXISTS "NotificationRead_notificationId_idx" ON "NotificationRead"("notificationId");
CREATE UNIQUE INDEX IF NOT EXISTS "NotificationRead_userId_notificationId_key" ON "NotificationRead"("userId", "notificationId");

-- ================= COACH DASHBOARD ENHANCEMENTS =================
-- Add diet adherence tracking to diet meal log
ALTER TABLE "DietMealLog" ADD COLUMN IF NOT EXISTS "calories" REAL;
ALTER TABLE "DietMealLog" ADD COLUMN IF NOT EXISTS "waterConsumed" REAL;

-- ================= WATER LOG ENHANCEMENTS =================
ALTER TABLE "WaterLog" ADD COLUMN IF NOT EXISTS "note" TEXT;

-- ================= NOTIFICATION BROADCAST ENHANCEMENTS =================
ALTER TABLE "NotificationBroadcast" ADD COLUMN IF NOT EXISTS "type" TEXT DEFAULT 'system_announcement';
ALTER TABLE "NotificationBroadcast" ADD COLUMN IF NOT EXISTS "icon" TEXT;
ALTER TABLE "NotificationBroadcast" ADD COLUMN IF NOT EXISTS "link" TEXT;