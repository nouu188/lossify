-- Additive on purpose: no table is rebuilt and no row is lost.

-- How fast a song is played, next to its key
ALTER TABLE "SpaceSong" ADD COLUMN "tempo" INTEGER;
ALTER TABLE "SpaceSong" ADD COLUMN "meter" TEXT;
