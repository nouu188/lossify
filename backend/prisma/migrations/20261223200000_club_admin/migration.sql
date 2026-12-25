-- Additive on purpose: no table is rebuilt and no row is lost.

-- Clubs that exist today were set up by the person who runs the server: they keep the AI.
ALTER TABLE "Workspace" ADD COLUMN "aiAllowed" BOOLEAN NOT NULL DEFAULT false;
UPDATE "Workspace" SET "aiAllowed" = true;

-- History for club admins
CREATE TABLE "ClubEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "subject" TEXT,
    "spaceId" TEXT,
    "changes" JSONB,
    "count" INTEGER,
    "via" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClubEvent_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ClubEvent_workspaceId_createdAt_idx" ON "ClubEvent"("workspaceId", "createdAt");
CREATE INDEX "ClubEvent_createdAt_idx" ON "ClubEvent"("createdAt");
