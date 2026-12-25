-- A rehearsal can begin without a time: everybody needed chooses one together. Additive: no row is read or changed, so every
-- rehearsal that exists stays as it is, with its time.
CREATE TABLE "RehearsalPoll" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "spaceId" TEXT NOT NULL,
    "rehearsalId" TEXT,
    "state" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL DEFAULT 0,
    "minutesBefore" INTEGER,
    "location" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "fullCast" BOOLEAN NOT NULL DEFAULT false,
    "songIds" JSONB NOT NULL,
    "answerBy" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "RehearsalPoll_spaceId_fkey" FOREIGN KEY ("spaceId") REFERENCES "Space" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "RehearsalPoll_rehearsalId_fkey" FOREIGN KEY ("rehearsalId") REFERENCES "Rehearsal" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "PollTime" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pollId" TEXT NOT NULL,
    "startsAt" DATETIME NOT NULL,
    "suggestedById" TEXT,
    CONSTRAINT "PollTime_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "RehearsalPoll" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PollTime_suggestedById_fkey" FOREIGN KEY ("suggestedById") REFERENCES "Member" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "PollAnswer" (
    "timeId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "reply" TEXT NOT NULL,
    "setByName" TEXT,
    "setById" TEXT,
    "updatedAt" DATETIME NOT NULL,

    PRIMARY KEY ("timeId", "memberId"),
    CONSTRAINT "PollAnswer_timeId_fkey" FOREIGN KEY ("timeId") REFERENCES "PollTime" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PollAnswer_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PollAnswer_setById_fkey" FOREIGN KEY ("setById") REFERENCES "Member" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "RehearsalPoll_rehearsalId_key" ON "RehearsalPoll"("rehearsalId");

CREATE INDEX "RehearsalPoll_spaceId_idx" ON "RehearsalPoll"("spaceId");

CREATE UNIQUE INDEX "PollTime_pollId_startsAt_key" ON "PollTime"("pollId", "startsAt");

CREATE INDEX "PollTime_suggestedById_idx" ON "PollTime"("suggestedById");

CREATE INDEX "PollAnswer_memberId_idx" ON "PollAnswer"("memberId");

CREATE INDEX "PollAnswer_setById_idx" ON "PollAnswer"("setById");
