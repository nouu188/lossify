-- "Leave me out of the AI" is the wish of a person, not of one membership: it was lost by leaving and joining again.
-- Whoever said it in one club has said it everywhere.
ALTER TABLE "User" ADD COLUMN "aiExcluded" BOOLEAN NOT NULL DEFAULT false;
UPDATE "User" SET "aiExcluded" = true
WHERE "id" IN (SELECT "userId" FROM "Member" WHERE "aiExcluded" AND "userId" IS NOT NULL);
ALTER TABLE "Member" DROP COLUMN "aiExcluded";

-- A club admin has corrected parts that the person chose. Without this they looked like parts that somebody filled in for a
-- person who had chosen none, and every show admin could change them.
ALTER TABLE "Member" ADD COLUMN "partsCorrected" BOOLEAN NOT NULL DEFAULT false;
