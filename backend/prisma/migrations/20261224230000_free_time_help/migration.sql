-- What the person themselves had said, for as long as somebody else's changes to their free time wait for their word.
-- Additive: no row is read or changed, so all free time that is there stays the person's own word.
CREATE TABLE "FreeTimeHelp" (
    "memberId" TEXT NOT NULL PRIMARY KEY,
    "writers" JSONB NOT NULL,
    "before" JSONB NOT NULL,
    "at" DATETIME NOT NULL,
    CONSTRAINT "FreeTimeHelp_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
