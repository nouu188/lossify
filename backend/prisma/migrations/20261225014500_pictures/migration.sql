-- Albums of pictures in Google Drive, one row for each shared folder or list of single files. Additive: no row is read or changed.
CREATE TABLE "PictureAlbum" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "spaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "folderId" TEXT,
    "folderKey" TEXT,
    "files" JSONB NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PictureAlbum_spaceId_fkey" FOREIGN KEY ("spaceId") REFERENCES "Space" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PictureAlbum_spaceId_folderId_key" ON "PictureAlbum"("spaceId", "folderId");
