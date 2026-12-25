import type { Tx } from '../database/prisma.service';

// SQLite: a single writer and one API process serialize every read-modify-write transaction, so these are no-ops.
// Postgres: lockSpace = `SELECT id FROM "Space" WHERE id = $1 FOR UPDATE`,
// lockMember = `SELECT id FROM "Member" WHERE id = $1 FOR UPDATE`, and lockUser and lockClub the same on "User" and
// "Workspace".
//
// Inside prisma.$transaction await only queries on `tx`: never a timer, a network call or a file. All queries of the
// server share one connection, so whatever a transaction waits for, everybody waits for.

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function lockSpace(_tx: Tx, _spaceId: string): Promise<void> {}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function lockMember(_tx: Tx, _memberId: string): Promise<void> {}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function lockUser(_tx: Tx, _userId: string): Promise<void> {}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function lockClub(_tx: Tx, _workspaceId: string): Promise<void> {}
