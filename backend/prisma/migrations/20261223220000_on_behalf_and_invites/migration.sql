-- Additive on purpose: no table is rebuilt and no row is lost. SQLite allows a new column with a foreign key as long as
-- it starts out empty.

-- Switch "Coordinators can invite people"
ALTER TABLE "Workspace" ADD COLUMN "showAdminsInvite" BOOLEAN NOT NULL DEFAULT false;

-- Who chose a person's parts, or wrote down their answer, for them. Empty: the person did it.
ALTER TABLE "Member" ADD COLUMN "partsById" TEXT REFERENCES "Member" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "RehearsalReply" ADD COLUMN "setById" TEXT REFERENCES "Member" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
