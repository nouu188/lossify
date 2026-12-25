-- Who brings what to a show, and when it has to be there. Stored is only what somebody decided: the instruments themselves
-- come from the setlist at every read. Additive: no row is read or changed, so every show starts with an undecided list.
ALTER TABLE "Space" ADD COLUMN "gearBy" DATETIME;
ALTER TABLE "Space" ADD COLUMN "gearByFor" TEXT;

CREATE TABLE "GearItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "spaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "isAdded" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT NOT NULL DEFAULT '',
    "atVenue" TEXT,
    "isOff" BOOLEAN NOT NULL DEFAULT false,
    "hereOn" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "GearItem_spaceId_fkey" FOREIGN KEY ("spaceId") REFERENCES "Space" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "GearBringer" (
    "itemId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "answer" TEXT,
    "answerFor" TEXT,
    "setByName" TEXT,
    "setById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,

    PRIMARY KEY ("itemId", "memberId"),
    CONSTRAINT "GearBringer_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "GearItem" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GearBringer_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GearBringer_setById_fkey" FOREIGN KEY ("setById") REFERENCES "Member" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "GearItem_spaceId_key_key" ON "GearItem"("spaceId", "key");

CREATE INDEX "GearBringer_memberId_idx" ON "GearBringer"("memberId");

CREATE INDEX "GearBringer_setById_idx" ON "GearBringer"("setById");

