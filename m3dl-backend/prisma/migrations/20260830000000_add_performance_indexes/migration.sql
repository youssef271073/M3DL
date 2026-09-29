-- CreateIndex
CREATE INDEX "CoachRequest_coachId_status_idx" ON "CoachRequest"("coachId", "status");

-- CreateIndex
CREATE INDEX "CoachTrainee_coachId_status_idx" ON "CoachTrainee"("coachId", "status");

-- CreateIndex
CREATE INDEX "DietMealLog_traineeId_eatenAt_idx" ON "DietMealLog"("traineeId", "eatenAt");

-- CreateIndex
CREATE INDEX "FinancialRecord_gymId_type_recordedAt_idx" ON "FinancialRecord"("gymId", "type", "recordedAt");

-- CreateIndex
CREATE INDEX "GymTrainee_gymId_createdAt_idx" ON "GymTrainee"("gymId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_userId_isRead_createdAt_idx" ON "Notification"("userId", "isRead", "createdAt");

-- CreateIndex
CREATE INDEX "NotificationBroadcast_target_createdAt_idx" ON "NotificationBroadcast"("target", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentRequest_status_createdAt_idx" ON "PaymentRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Subscription_isActive_endsAt_idx" ON "Subscription"("isActive", "endsAt");

-- CreateIndex
CREATE INDEX "SystemMessage_userId_isRead_createdAt_idx" ON "SystemMessage"("userId", "isRead", "createdAt");

-- CreateIndex
CREATE INDEX "WaterLog_traineeId_loggedAt_idx" ON "WaterLog"("traineeId", "loggedAt");

-- CreateIndex
CREATE INDEX "WorkoutLog_traineeId_exerciseId_loggedAt_idx" ON "WorkoutLog"("traineeId", "exerciseId", "loggedAt");

-- CreateIndex
CREATE INDEX "WorkoutSession_traineeId_startedAt_idx" ON "WorkoutSession"("traineeId", "startedAt");

