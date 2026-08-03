# Lossify Product and Database Context

Status: Working draft  
Last updated: August 3, 2026

This document records the current understanding of Lossify's product, user
workflows, and database design decisions. It is intentionally incomplete and
will be updated as remaining product decisions are discussed.

## Product Summary

Lossify is a multi-workspace application for music clubs to plan shows,
coordinate performers, and schedule rehearsals. Each club has its own
workspace and isolated data.

The main workflow is:

```text
Propose songs
  -> finalize and group songs into show concepts
  -> define required musical roles
  -> assign one or more performers to each role
  -> members submit availability
  -> space admins schedule rehearsals
```

The initial expected scale is approximately 100-200 registered users. This is
not an estimate of simultaneous users.

## Current Frontend

### Public pages

- Landing page introducing the workspace.
- Preview login with mock Member and Admin roles.
- Not-found page.

### Application shell

- Responsive and collapsible navigation sidebar.
- Workspace and route context in the header.
- Light, dark, and system theme selection.
- Mock role switching for prototype review.
- Global Search and Notifications controls are currently placeholders.

### Workspace pages

- `Spaces` displays show/event cards with date, venue, status, member count,
  and song count.
- `My Assignments`, global `Members`, `Profile`, and `Admin` are currently
  placeholder pages.

### Space pages

- `Overview` summarizes finalized songs, incomplete information, and
  assignments.
- `Finalized songs` displays the ordered show lineup grouped into concepts.
- `Picking songs` is the candidate pool where members propose songs before
  finalization.
- `Members` displays the people participating in the space and the musical
  roles they can perform.
- `Activity` contains the shared song schedule, personal availability, and
  admin rehearsal planning.

### Existing interactions

- Members can propose songs to a space's picking pool.
- Space admins can edit candidates, define musical roles, assign performers,
  finalize candidates, and return finalized candidates to picking.
- Space admins can add finalized songs directly, add concepts, reorder the
  lineup, move songs between concepts, and remove finalized songs.
- Members can submit and remove personal availability. Overlapping slots are
  merged by the current frontend prototype.
- Space admins can inspect performer availability and add, adjust, confirm, or
  remove rehearsal sessions.
- Desktop song views use dense comparison tables; mobile uses cards.

The frontend currently uses Redux mock data and is not connected to the NestJS
backend.

## Confirmed Database Direction

### Technology and scale

- Use a single PostgreSQL database.
- Keep the application as a relational monolith at the current scale.
- Redis, partitioning, microservices, and event sourcing are not required.
- Use foreign keys, transactions, targeted indexes, and regular backups.
- Store timestamps as `timestamptz` and display them in the product timezone,
  currently `Asia/Ho_Chi_Minh`.

### Multi-workspace tenancy

- Multiple music clubs can create separate workspaces.
- Workspace data must be isolated from other workspaces.
- A user may belong to multiple workspaces with a different role in each.
- Product roles must be stored on membership records, not directly on the
  global user record.

### Authentication

- Google is the only authentication provider.
- Lossify will not store user passwords.
- A user record should retain the stable Google identity identifier together
  with the email and profile information needed by Lossify.
- For the MVP, joining a workspace is invitation-only. A workspace admin
  invites the member's Google email; there is no public joining or join-request
  flow.

### Roles and permissions

Lossify uses the same two role names at two scopes:

```text
admin | member
```

`workspace_members.role`:

- `admin` manages the workspace, workspace membership, song catalog, and all
  spaces in the workspace.
- `member` is a regular club member.

`space_members.role`:

- `admin` manages that specific space's lineup, assignments, participating
  members, and rehearsals.
- `member` participates in the space, proposes songs, submits availability,
  and views plans.

Permission rules agreed so far:

- Only workspace admins can create spaces.
- A workspace admin is implicitly an admin of every space.
- A workspace admin can view and administer every space without requiring an
  explicit `space_members` record.
- Regular workspace members can view a space only when they have a
  `space_members` record for it.
- A workspace member may be made an admin of selected spaces.
- The creator of a space becomes its first space admin.
- A space admin may add existing workspace members to that space.
- Space membership is admin-managed; regular members cannot join a space by
  themselves.
- A space admin cannot invite users into the workspace or grant workspace
  admin access.
- There is no separate workspace owner role.
- The backend must prevent removal or demotion of the last workspace admin.

### Songs, picking, and finalization

Use one `space_songs` entity for both picking and finalized songs instead of
creating separate candidate and finalized records.

Suggested lifecycle:

```text
picking -> finalized
```

- A picking song appears in the candidate pool.
- Finalizing updates the same record with its concept and lineup position.
- Roles and assignments remain attached during finalization and
  unfinalization.
- Unfinalizing removes finalized placement information and returns the record
  to picking.
- The initial lifecycle has only `picking` and `finalized` states. Removed,
  rejected, withdrawn, and archived are not lifecycle states for now.
- The same catalog song can appear at most once in a space.
- Adding a new catalog song directly to the finalized lineup creates the
  catalog record and finalized `space_songs` record in one transaction.

### Roles and assignments

- Assignments do not have suggested or confirmed states.
- One required musical role can have multiple assigned performers.
- A song should have one role definition per required musical role, with a
  many-to-many assignment table linking members to that role.
- Duplicate assignment of the same member to the same song role must be
  prevented.
- Only space admins and implicit workspace admins manage required roles and
  performer assignments.
- An assigned performer must be a member of the space.
- Member capabilities are informational and do not restrict assignments.

Conceptually:

```text
space_song
  -> space_song_roles
       -> space_song_role_assignments
            -> workspace_member
```

### Concepts and lineup ordering

- Space admins can create, rename, reorder, and delete concepts.
- Concept names must be unique within a space after trimming and
  case-normalization.
- A concept can be deleted only when it contains no finalized songs.
- Before deleting a populated concept, an admin must move its songs to another
  concept or return them to picking.
- Deleting a concept must never cascade into deleting songs, roles,
  assignments, or rehearsal sessions.
- A space may temporarily have no concepts, but a song cannot be finalized
  without selecting a concept.
- Concept and finalized-song reordering must be performed transactionally so
  positions remain valid and unique.

### Availability and rehearsals

- Members manage only their own availability slots.
- Space admins and implicit workspace admins can view availability for all
  space members.
- Rehearsal participants are derived from the song's current assignments for
  the MVP; participant snapshots are not stored.

### MVP scope limits

- Notifications, archival states, participant snapshots, and complex retention
  policies are deferred until after the MVP.
- Use straightforward foreign keys, uniqueness constraints, and timestamps;
  add more elaborate history or retention behavior only when the product needs
  it.

Deferred does not mean discarded. The following ideas remain recorded for a
later product phase:

- rejected, withdrawn, or archived song states;
- explicit rehearsal-participant snapshots;
- in-app or external notifications;
- soft deletion and longer-term audit-retention rules;
- public workspace discovery or member join requests.

## Draft Entity Inventory

The working schema is expected to include:

- `users`: Google identity and global user profile.
- `workspaces`: tenant/music-club records.
- `workspace_members`: user membership and workspace-level role.
- `workspace_invitations`: invitations to join a workspace.
- `musical_roles`: workspace musical-role catalog.
- `member_capabilities`: roles a workspace member can perform.
- `spaces`: shows or events within a workspace.
- `space_members`: participation and space-level role.
- `songs`: reusable workspace song catalog.
- `sections`: ordered concepts or segments within a space.
- `space_songs`: songs in picking or finalized lifecycle stages.
- `space_song_roles`: musical roles required for a space song.
- `space_song_role_assignments`: one or more members assigned to a role.
- `availability_slots`: member availability commitments for a space.
- `rehearsal_sessions`: scheduled or confirmed rehearsals for a space song.
- `activity_logs`: important mutations for audit and activity display.

A future schema may add `rehearsal_participants`, `notifications`, and archival
metadata when their deferred workflows are introduced.

Names and exact columns remain draft until the outstanding behavior is
confirmed.

## Draft Integrity Rules

- A user can have at most one membership record per workspace.
- A space member must already be a member of the space's workspace.
- A member can have at most one membership record per space.
- Records connected through a space must belong to the same workspace.
- A space song's finalized position must be unique within its space.
- A catalog song can have at most one `space_songs` record in a given space.
- A finalized space song must have a section and position.
- A picking space song must not occupy a finalized lineup position.
- A song role can have multiple members, but the same member cannot be
  assigned to that role twice.
- Availability and rehearsal end times must be later than their start times.
- Destructive mutations must define whether dependent assignments and future
  rehearsal sessions are deleted, blocked, or retained as history.

## Topics Still to Discuss

1. Workspace admin management: who can promote another admin when there is no
   separate owner role.
2. Song catalog editing: whether a space admin can edit shared catalog metadata
   that may affect the same song in other spaces.
3. ORM and migration tooling for the NestJS backend.
