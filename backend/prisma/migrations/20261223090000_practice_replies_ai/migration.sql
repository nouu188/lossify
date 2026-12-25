-- Additive on purpose: columns are added or renamed in place, so no table is rebuilt and no row is lost.

-- Clubs, members, shows
ALTER TABLE "Workspace" ADD COLUMN "aiEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Member" ADD COLUMN "calendarToken" TEXT;
ALTER TABLE "Member" ADD COLUMN "aiExcluded" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX "Member_calendarToken_key" ON "Member"("calendarToken");
ALTER TABLE "Space" ADD COLUMN "cover" JSONB NOT NULL DEFAULT '{"ink":"lacquer","motif":"rays"}';

-- Existing shows in one club get different inks, in the order they were created.
UPDATE "Space" SET "cover" = (
  SELECT CASE (COUNT(*) % 8)
    WHEN 0 THEN '{"ink":"lacquer","motif":"rays"}'
    WHEN 1 THEN '{"ink":"turmeric","motif":"strings"}'
    WHEN 2 THEN '{"ink":"jade","motif":"waves"}'
    WHEN 3 THEN '{"ink":"indigo","motif":"moon"}'
    WHEN 4 THEN '{"ink":"rose","motif":"birds"}'
    WHEN 5 THEN '{"ink":"leaf","motif":"hills"}'
    WHEN 6 THEN '{"ink":"plum","motif":"lotus"}'
    ELSE '{"ink":"slate","motif":"lamp"}' END
  FROM "Space" AS "earlier"
  WHERE "earlier"."workspaceId" = "Space"."workspaceId" AND "earlier"."id" < "Space"."id"
);

-- Songs: any recording, not only YouTube
ALTER TABLE "SpaceSong" RENAME COLUMN "youtubeUrl" TO "recordingUrl";
ALTER TABLE "SpaceSong" ADD COLUMN "cover" JSONB;
ALTER TABLE "SpaceSong" ADD COLUMN "durationSec" INTEGER;
ALTER TABLE "SpaceSong" ADD COLUMN "cues" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "SpaceSong" ADD COLUMN "recordingTone" TEXT;


CREATE TABLE "SongTake" (
    "songId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "liked" BOOLEAN NOT NULL DEFAULT false,
    "readiness" TEXT,
    "tone" TEXT,
    "updatedAt" DATETIME NOT NULL,

    PRIMARY KEY ("songId", "memberId"),
    CONSTRAINT "SongTake_songId_fkey" FOREIGN KEY ("songId") REFERENCES "SpaceSong" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SongTake_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "RehearsalReply" (
    "rehearsalId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "reply" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "updatedAt" DATETIME NOT NULL,

    PRIMARY KEY ("rehearsalId", "memberId"),
    CONSTRAINT "RehearsalReply_rehearsalId_fkey" FOREIGN KEY ("rehearsalId") REFERENCES "Rehearsal" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "RehearsalReply_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "AiConsent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "memberId" TEXT NOT NULL,
    "textVersion" INTEGER NOT NULL,
    "grantedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" DATETIME,
    CONSTRAINT "AiConsent_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "AiConversation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "memberId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "promptVersion" INTEGER NOT NULL,
    "transcript" JSONB NOT NULL,
    "messages" JSONB NOT NULL,
    "people" JSONB NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AiConversation_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "AiProposal" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "conversationId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "spaceId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "args" JSONB NOT NULL,
    "preview" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AiProposal_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "AiConversation" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "AiRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "memberId" TEXT,
    "userId" TEXT,
    "messageId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "promptVersion" INTEGER NOT NULL,
    "consentVersion" INTEGER NOT NULL,
    "requestIds" JSONB NOT NULL,
    "tools" JSONB NOT NULL,
    "proposals" JSONB NOT NULL,
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "cachedTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "outcome" TEXT NOT NULL,
    "reportReason" TEXT,
    "reportText" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AiRun_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "SongTake_memberId_idx" ON "SongTake"("memberId");

CREATE INDEX "RehearsalReply_memberId_idx" ON "RehearsalReply"("memberId");

CREATE INDEX "AiConsent_memberId_textVersion_idx" ON "AiConsent"("memberId", "textVersion");

CREATE INDEX "AiConversation_memberId_updatedAt_idx" ON "AiConversation"("memberId", "updatedAt");

CREATE INDEX "AiConversation_updatedAt_idx" ON "AiConversation"("updatedAt");

CREATE INDEX "AiProposal_conversationId_idx" ON "AiProposal"("conversationId");

CREATE INDEX "AiRun_workspaceId_createdAt_idx" ON "AiRun"("workspaceId", "createdAt");

CREATE INDEX "AiRun_memberId_createdAt_idx" ON "AiRun"("memberId", "createdAt");

CREATE INDEX "AiRun_userId_createdAt_idx" ON "AiRun"("userId", "createdAt");

CREATE INDEX "AiRun_messageId_idx" ON "AiRun"("messageId");

