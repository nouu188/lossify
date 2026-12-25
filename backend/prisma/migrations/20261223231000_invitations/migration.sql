-- Adding an address by email only invites. Who did it is shown to the person who is asked. Additive: no table is rebuilt.
ALTER TABLE "Member" ADD COLUMN "invitedById" TEXT REFERENCES "Member" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- GET /me looks for waiting invitations to the address of the caller.
CREATE INDEX "Member_email_idx" ON "Member"("email");
