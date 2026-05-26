-- CreateTable
CREATE TABLE "Exercise" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "muscle" TEXT NOT NULL,
    "category" TEXT,
    "equipment" TEXT,
    "difficulty" TEXT,
    "trainingType" TEXT,
    "defaultSets" INTEGER,
    "defaultReps" TEXT,
    "defaultRestSeconds" INTEGER,
    "needsWarmup" BOOLEAN NOT NULL DEFAULT false,
    "allowBreakWeight" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "isCustom" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Exercise_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "Exercise" ADD CONSTRAINT "Exercise_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
