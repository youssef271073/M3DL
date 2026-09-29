-- Add Arabic/description fields to MuscleLibrary
ALTER TABLE "MuscleLibrary" ADD COLUMN IF NOT EXISTS "nameAr" TEXT;
ALTER TABLE "MuscleLibrary" ADD COLUMN IF NOT EXISTS "shortDescription" TEXT;
ALTER TABLE "MuscleLibrary" ADD COLUMN IF NOT EXISTS "mainFunction" TEXT;
ALTER TABLE "MuscleLibrary" ADD COLUMN IF NOT EXISTS "bestExercises" TEXT DEFAULT '[]';

-- Add title field to MuscleFunction
ALTER TABLE "MuscleFunction" ADD COLUMN IF NOT EXISTS "title" TEXT;

-- Add detailed injury fields to MuscleInjury
ALTER TABLE "MuscleInjury" ADD COLUMN IF NOT EXISTS "nameAr" TEXT;
ALTER TABLE "MuscleInjury" ADD COLUMN IF NOT EXISTS "descriptionAr" TEXT;
ALTER TABLE "MuscleInjury" ADD COLUMN IF NOT EXISTS "whatIsIt" TEXT;
ALTER TABLE "MuscleInjury" ADD COLUMN IF NOT EXISTS "whyHappens" TEXT;
ALTER TABLE "MuscleInjury" ADD COLUMN IF NOT EXISTS "commonMistakes" TEXT DEFAULT '[]';
ALTER TABLE "MuscleInjury" ADD COLUMN IF NOT EXISTS "preventionTips" TEXT DEFAULT '[]';
ALTER TABLE "MuscleInjury" ADD COLUMN IF NOT EXISTS "equipmentId" TEXT;
ALTER TABLE "MuscleInjury" ADD COLUMN IF NOT EXISTS "injuryType" TEXT DEFAULT 'general';

-- Add equipment synonyms
ALTER TABLE "Equipment" ADD COLUMN IF NOT EXISTS "synonyms" TEXT DEFAULT '[]';
ALTER TABLE "Equipment" ADD COLUMN IF NOT EXISTS "abbreviations" TEXT DEFAULT '[]';

-- Add exercise versioning
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "seedVersion" TEXT DEFAULT 'V1';
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "futureSupport" TEXT DEFAULT '{}';

-- Add indexes for search
CREATE INDEX IF NOT EXISTS "Exercise_seedVersion_idx" ON "Exercise"("seedVersion");
CREATE INDEX IF NOT EXISTS "MuscleInjury_equipmentId_idx" ON "MuscleInjury"("equipmentId");