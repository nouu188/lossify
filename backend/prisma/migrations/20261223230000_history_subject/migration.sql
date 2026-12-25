-- Whose name an entry of the club's history holds, so that it can go when their account is deleted.
ALTER TABLE "ClubEvent" ADD COLUMN "subjectId" TEXT;
