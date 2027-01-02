-- CreateTable
CREATE TABLE "Animation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "characterId" TEXT NOT NULL,
    "sourceAssetId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "frameCount" INTEGER NOT NULL,
    "fps" INTEGER NOT NULL,
    "direction" TEXT NOT NULL DEFAULT 'side',
    "framesJson" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "generationId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Animation_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Animation_sourceAssetId_fkey" FOREIGN KEY ("sourceAssetId") REFERENCES "Asset" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Animation_generationId_fkey" FOREIGN KEY ("generationId") REFERENCES "Generation" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Animation_generationId_key" ON "Animation"("generationId");

-- CreateIndex
CREATE INDEX "Animation_characterId_idx" ON "Animation"("characterId");

-- CreateIndex
CREATE INDEX "Animation_sourceAssetId_idx" ON "Animation"("sourceAssetId");
