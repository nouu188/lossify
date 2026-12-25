-- A link for public posts. Whoever opens it can ask to join, and a club admin answers. Additive: clubs start without the
-- link, and no row is read or changed.
ALTER TABLE "Workspace" ADD COLUMN "askCode" TEXT;
ALTER TABLE "Workspace" ADD COLUMN "askOpen" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX "Workspace_askCode_key" ON "Workspace"("askCode");

-- When somebody asked, kept with their membership: it was their own wish.
ALTER TABLE "Member" ADD COLUMN "askedAt" DATETIME;

CREATE TABLE "JoinRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "capabilities" JSONB NOT NULL,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "declinedAt" DATETIME,
    CONSTRAINT "JoinRequest_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "JoinRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "JoinRequest_userId_idx" ON "JoinRequest"("userId");
CREATE INDEX "JoinRequest_createdAt_idx" ON "JoinRequest"("createdAt");
CREATE UNIQUE INDEX "JoinRequest_workspaceId_userId_key" ON "JoinRequest"("workspaceId", "userId");
