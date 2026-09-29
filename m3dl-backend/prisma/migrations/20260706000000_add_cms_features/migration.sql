-- Add Notes model for Super Owner
CREATE TABLE "SuperOwnerNote" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "category" TEXT DEFAULT 'general',
    "isPinned" BOOLEAN DEFAULT false,
    "isArchived" BOOLEAN DEFAULT false,
    "isRichText" BOOLEAN DEFAULT false,
    "images" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SuperOwnerNote_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SuperOwnerNote_userId_idx" ON "SuperOwnerNote"("userId");
CREATE INDEX "SuperOwnerNote_category_idx" ON "SuperOwnerNote"("category");
CREATE INDEX "SuperOwnerNote_isPinned_idx" ON "SuperOwnerNote"("isPinned");
CREATE INDEX "SuperOwnerNote_isArchived_idx" ON "SuperOwnerNote"("isArchived");

-- Add ExerciseGuideTip model
CREATE TABLE "ExerciseGuideTip" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "titleAr" TEXT,
    "exerciseId" TEXT,
    "equipmentId" TEXT,
    "primaryMuscleId" TEXT,
    "secondaryMuscles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "difficulty" TEXT DEFAULT 'beginner',
    "executionSteps" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "commonMistakes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "injuryRisks" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "howToAvoidInjury" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "safetyNotes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "machineImageUrl" TEXT,
    "exerciseImageUrl" TEXT,
    "gifUrl" TEXT,
    "videoUrl" TEXT,
    "isActive" BOOLEAN DEFAULT true,
    "order" INTEGER DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExerciseGuideTip_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ExerciseGuideTip_exerciseId_idx" ON "ExerciseGuideTip"("exerciseId");
CREATE INDEX "ExerciseGuideTip_equipmentId_idx" ON "ExerciseGuideTip"("equipmentId");
CREATE INDEX "ExerciseGuideTip_isActive_idx" ON "ExerciseGuideTip"("isActive");

-- Add Announcement model
CREATE TABLE "Announcement" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "target" TEXT DEFAULT 'all',
    "type" TEXT DEFAULT 'announcement',
    "icon" TEXT,
    "link" TEXT,
    "createdById" TEXT NOT NULL,
    "isActive" BOOLEAN DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Announcement_target_idx" ON "Announcement"("target");
CREATE INDEX "Announcement_type_idx" ON "Announcement"("type");
CREATE INDEX "Announcement_createdById_idx" ON "Announcement"("createdById");

-- Add FeatureFlag model
CREATE TABLE "FeatureFlag" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "enabled" BOOLEAN DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeatureFlag_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FeatureFlag_key_key" ON "FeatureFlag"("key");

-- Add ChatMessage fields for new features
ALTER TABLE "ChatMessage" ADD COLUMN IF NOT EXISTS "seenAt" TIMESTAMP(3);
ALTER TABLE "ChatMessage" ADD COLUMN IF NOT EXISTS "deliveredAt" TIMESTAMP(3);
ALTER TABLE "ChatMessage" ADD COLUMN IF NOT EXISTS "isDeleted" BOOLEAN DEFAULT false;
ALTER TABLE "ChatMessage" ADD COLUMN IF NOT EXISTS "attachmentUrl" TEXT;
ALTER TABLE "ChatMessage" ADD COLUMN IF NOT EXISTS "attachmentType" TEXT;
ALTER TABLE "ChatMessage" ADD COLUMN IF NOT EXISTS "attachmentName" TEXT;

-- Add User lastSeen field
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastSeenAt" TIMESTAMP(3);

-- Add typing indicator model
CREATE TABLE "TypingIndicator" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "conversationWithId" TEXT NOT NULL,
    "isTyping" BOOLEAN DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TypingIndicator_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TypingIndicator_userId_conversationWithId_key" ON "TypingIndicator"("userId", "conversationWithId");

-- Add Achievement SVG icon field
ALTER TABLE "Achievement" ADD COLUMN IF NOT EXISTS "svgIcon" TEXT;

-- Add M3DLTip type field for General/Exercise Guide
ALTER TABLE "M3DLTip" ADD COLUMN IF NOT EXISTS "tipType" TEXT DEFAULT 'general';
ALTER TABLE "M3DLTip" ADD COLUMN IF NOT EXISTS "exerciseGuideId" TEXT;

-- Add foreign key for ExerciseGuideTip
ALTER TABLE "ExerciseGuideTip" ADD CONSTRAINT "ExerciseGuideTip_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "Exercise"("id") ON DELETE SET NULL;
ALTER TABLE "ExerciseGuideTip" ADD CONSTRAINT "ExerciseGuideTip_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE SET NULL;
ALTER TABLE "ExerciseGuideTip" ADD CONSTRAINT "ExerciseGuideTip_primaryMuscleId_fkey" FOREIGN KEY ("primaryMuscleId") REFERENCES "MuscleLibrary"("id") ON DELETE SET NULL;

-- Add foreign key for SuperOwnerNote
ALTER TABLE "SuperOwnerNote" ADD CONSTRAINT "SuperOwnerNote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE;

-- Add foreign key for Announcement
ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE;