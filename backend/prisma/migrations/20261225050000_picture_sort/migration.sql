-- Sorting the pictures of a show together, and single pictures that admins took off a show. Three new tables: no row is read or changed.
CREATE TABLE "HiddenPicture" (
    "spaceId" TEXT NOT NULL,
    "driveId" TEXT NOT NULL,
    "copyOf" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("spaceId", "driveId"),
    CONSTRAINT "HiddenPicture_spaceId_fkey" FOREIGN KEY ("spaceId") REFERENCES "Space" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "PictureSort" (
    "spaceId" TEXT NOT NULL PRIMARY KEY,
    "albumIds" JSONB NOT NULL,
    "forClub" BOOLEAN NOT NULL DEFAULT false,
    "hint" TEXT NOT NULL DEFAULT '',
    "leftOut" JSONB NOT NULL,
    "readIds" JSONB NOT NULL,
    "stoppedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PictureSort_spaceId_fkey" FOREIGN KEY ("spaceId") REFERENCES "Space" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "PicturePortion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "spaceId" TEXT NOT NULL,
    "albumId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "pictures" JSONB NOT NULL,
    "letters" TEXT NOT NULL,
    "takenById" TEXT,
    "takenAt" DATETIME,
    "answeredAt" DATETIME,
    CONSTRAINT "PicturePortion_spaceId_fkey" FOREIGN KEY ("spaceId") REFERENCES "PictureSort" ("spaceId") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PicturePortion_takenById_fkey" FOREIGN KEY ("takenById") REFERENCES "Member" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "PicturePortion_takenById_idx" ON "PicturePortion"("takenById");
CREATE UNIQUE INDEX "PicturePortion_spaceId_position_key" ON "PicturePortion"("spaceId", "position");
