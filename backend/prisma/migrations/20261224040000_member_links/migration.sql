-- Deleting a member empties every link to them. Without an index SQLite looked through the whole table for each link and
-- each person, and nobody got an answer meanwhile.
CREATE INDEX "Member_partsById_idx" ON "Member"("partsById");
CREATE INDEX "Member_invitedById_idx" ON "Member"("invitedById");
CREATE INDEX "SpaceSong_proposedById_idx" ON "SpaceSong"("proposedById");
CREATE INDEX "SpaceSong_updatedById_idx" ON "SpaceSong"("updatedById");
CREATE INDEX "Rehearsal_updatedById_idx" ON "Rehearsal"("updatedById");
CREATE INDEX "RehearsalReply_setById_idx" ON "RehearsalReply"("setById");

-- Nobody ever read it, and it kept the id of people whose membership was deleted. No table is rebuilt.
ALTER TABLE "Rehearsal" DROP COLUMN "createdById";
