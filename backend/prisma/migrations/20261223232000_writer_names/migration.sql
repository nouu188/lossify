-- Parts and answers that somebody else wrote down stay marked when that person leaves the club: the foreign key turns
-- to null then, the name does not. Additive: no table is rebuilt.
ALTER TABLE "Member" ADD COLUMN "partsByName" TEXT;
ALTER TABLE "RehearsalReply" ADD COLUMN "setByName" TEXT;

UPDATE "Member" SET "partsByName" = (
  SELECT "User"."name" FROM "Member" AS "writer" JOIN "User" ON "User"."id" = "writer"."userId"
  WHERE "writer"."id" = "Member"."partsById"
) WHERE "partsById" IS NOT NULL;
UPDATE "RehearsalReply" SET "setByName" = (
  SELECT "User"."name" FROM "Member" AS "writer" JOIN "User" ON "User"."id" = "writer"."userId"
  WHERE "writer"."id" = "RehearsalReply"."setById"
) WHERE "setById" IS NOT NULL;
