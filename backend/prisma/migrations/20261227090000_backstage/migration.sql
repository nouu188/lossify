-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN "membersAddPictures" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "BackstagePicture" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fileId" TEXT NOT NULL,
    "spaceId" TEXT NOT NULL,
    "memberId" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "bytes" INTEGER NOT NULL,
    "takenAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isKept" BOOLEAN NOT NULL DEFAULT false,
    "endedAt" DATETIME,
    "removedAt" DATETIME,
    "removedById" TEXT,
    CONSTRAINT "BackstagePicture_spaceId_fkey" FOREIGN KEY ("spaceId") REFERENCES "Space" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "BackstagePicture_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "BackstagePicture_fileId_key" ON "BackstagePicture"("fileId");

-- CreateIndex
CREATE INDEX "BackstagePicture_spaceId_takenAt_idx" ON "BackstagePicture"("spaceId", "takenAt");

-- CreateIndex
CREATE INDEX "BackstagePicture_memberId_createdAt_idx" ON "BackstagePicture"("memberId", "createdAt");

-- CreateIndex
CREATE INDEX "BackstagePicture_removedById_removedAt_idx" ON "BackstagePicture"("removedById", "removedAt");

