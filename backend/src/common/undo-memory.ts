import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { DriveRef, SongPart, WriterDto } from '../contracts/api';
import { MINUTE, renameSongParts } from '../contracts/logic';
import type { Interval, PartNames } from '../contracts/logic';
import { because } from '../contracts/problems';
import type {
  GearBringer,
  HiddenPicture,
  PictureAlbum,
  PollAnswer,
  PollTime,
  Rehearsal,
  RehearsalPoll,
  RehearsalReply,
  SongTake,
  Space,
  SpaceSong,
} from '../generated/prisma/client';
import { AppError, notFound, staleVersion } from './app-error';
import type { GearRow } from './gear-list';
import { asJson, parseParts } from './json-columns';
import type { RehearsalRow } from './mappers';

/** As long as an undo can be useful: the person who made the change is still in front of the screen. */
export const UNDO_MS = 15 * MINUTE;
const CAN_CHANGE = new Set<string>(['limit/reached', 'rehearsal/duplicate']);
/** Of one person and one kind. Many answers at a rehearsal take away neither a removal nor anything of somebody else. */
const PER_PERSON = 100;

export type TimeAndPlace = Pick<Rehearsal, 'startsAt' | 'endsAt' | 'location'>;

/** Where somebody stood on a part, or on a stretch of the recording: `index` is their place among the people on it. */
export interface PartPlace {
  songId: string;
  partId: string;
  index: number;
}

/** Parts that were taken out of one song. */
export interface PartsOfSong {
  songId: string;
  /** Ids of all parts that the song had. Another one of the same name was added since. */
  had: string[];
  /** `at` is the place of the part among those, first to last. */
  parts: { part: SongPart; at: number }[];
}

/** A row of PictureAlbum with its Json read. */
export type StoredAlbum = Omit<PictureAlbum, 'files'> & { files: DriveRef[] };

/** A thing to bring as it was stored, and what a change made of it. null = nothing was or is stored. */
export interface GearRowChange {
  key: string;
  before: GearRow | null;
  after: { id: string; version: number } | null;
}
/** When everything has to be there, and the day of the show that this was said for. */
export type GearTime = Pick<Space, 'gearBy' | 'gearByFor'>;

/** Everything that is kept. Somebody's own words are in here, so none of it is logged, stored or sent. */
export interface UndoData {
  /** A person who was removed from a show. */
  'removed-person': {
    role: string;
    createdAt: Date;
    places: PartPlace[];
    /** On stretches of the recordings. */
    stretches: PartPlace[];
    takes: SongTake[];
    replies: (RehearsalReply & { rehearsal: TimeAndPlace })[];
    removedAt: Date;
    /** What they were down to bring. */
    gear: GearBringer[];
    /** Which times would suit them, for rehearsals whose time is being chosen. With how far that was. */
    pollAnswers: (PollAnswer & { time: { poll: { state: string } } })[];
  };
  /** The answer that a show admin replaced, for the rehearsal as it was then. */
  'replaced-reply': {
    /** null = there was no answer. */
    before: RehearsalReply | null;
    /** `updatedAt` of the answer they wrote; null = they took their own one back. */
    writtenAt: Date | null;
    rehearsal: TimeAndPlace;
  };
  /** With who suggested it and who stood on its parts. `inShow`: since when everybody was in the show, by member id. */
  'deleted-song': {
    song: SpaceSong;
    takes: SongTake[];
    inShow: Map<string, number>;
  };
  /** Parts that were taken out of songs, with who was on them. `inShow` as above. */
  'removed-parts': { songs: PartsOfSong[]; inShow: Map<string, number> };
  /** What others had changed in somebody's free time before it was put back as it was, and who they were. */
  'put-back-free-time': {
    writers: WriterDto[];
    added: Interval[];
    removed: Interval[];
  };
  /** Albums of a show as they were, and as the change left them. null = there was or is none. */
  pictures: {
    did: 'pictures-added' | 'pictures-removed';
    albums: {
      id: string;
      before: StoredAlbum | null;
      after: StoredAlbum | null;
    }[];
    /** Hidden pictures that adding them brought back. */
    shown?: Pick<HiddenPicture, 'driveId' | 'copyOf'>[];
  };
  gear:
    { rows: GearRowChange[] } | { time: Record<'before' | 'after', GearTime> };
  /** What was there before a time that was chosen together was set. */
  'set-time': {
    poll: RehearsalPoll & { times: (PollTime & { answers: PollAnswer[] })[] };
    /** The rehearsal at its old time, with its answers. null = it had no time. */
    before: RehearsalRow | null;
    timeId: string;
    /** The rehearsal as the setting left it: anything newer was said or changed since. */
    after: Pick<RehearsalRow, 'version' | 'replies'>;
    /** Whoever set it could because they run the show. */
    asAdmin: boolean;
  };
}

/** What the undo belongs to. All of it has to be the same when it is used. */
export interface UndoSubject {
  workspaceId: string;
  /** Not for free time: it belongs to no show. */
  spaceId?: string;
  /** Not for a deleted song: it is nobody's. For parts, pictures, things to bring and a time that was set: whoever did it. */
  memberId?: string;
  rehearsalId?: string;
  songId?: string;
}

interface Kept {
  kind: keyof UndoData;
  subject: UndoSubject;
  /** Member who made the change. */
  by: string;
  /** Other people whose words are in the data. */
  about: string[];
  data: unknown;
  /** Changed since: bringing it back would overwrite that, or no longer fit. */
  outdated?: boolean;
  until: number;
  timer: NodeJS.Timeout;
}

/**
 * What the database has forgotten and an undo can bring back. Only in the memory of this one process, for 15 minutes:
 * a restart ends every undo early. Only the person who made the change gets the id.
 */
@Injectable()
export class UndoMemory implements OnModuleDestroy {
  private readonly kept = new Map<string, Kept>();

  get size(): number {
    return this.kept.size;
  }

  /**
   * Call after the change is committed. `about`: members with something of theirs in the data, when the subject does not
   * name them.
   */
  keep<K extends keyof UndoData>(
    kind: K,
    subject: UndoSubject,
    by: string,
    data: UndoData[K],
    about: string[] = [],
  ): { undoId: string } {
    const alike = [...this.kept].filter(
      ([, other]) => other.kind === kind && other.by === by,
    );
    if (alike.length >= PER_PERSON) this.drop(alike[0][0]);

    const undoId = randomUUID();
    const until = Date.now() + UNDO_MS;
    const timer = setTimeout(() => this.kept.delete(undoId), UNDO_MS).unref();
    this.kept.set(undoId, { kind, subject, by, about, data, until, timer });
    return { undoId };
  }

  /** The id of an undo that can still be used, by what it would bring back. */
  find<K extends keyof UndoData>(
    kind: K,
    subject: UndoSubject,
    isIt: (data: UndoData[K]) => boolean,
  ): string | null {
    for (const [undoId, kept] of this.kept)
      if (
        kept.kind === kind &&
        isSame(kept.subject, subject) &&
        !kept.outdated &&
        kept.until > Date.now() &&
        isIt(kept.data as UndoData[K])
      )
        return undoId;
    return null;
  }

  /** Works once. 404 for an id that is unknown, used, too old or about something else; 409 once it is outdated. */
  async use<K extends keyof UndoData, T>(
    kind: K,
    subject: UndoSubject,
    undoId: string,
    bringBack: (data: UndoData[K]) => Promise<T>,
  ): Promise<T> {
    const kept = this.kept.get(undoId);
    if (
      !kept ||
      kept.kind !== kind ||
      !isSame(kept.subject, subject) ||
      // A computer that was asleep fires its timers late.
      kept.until <= Date.now()
    ) {
      throw notFound(because('too-late-to-undo'));
    }
    // Out before the first wait, so that a second click finds nothing.
    this.kept.delete(undoId);
    if (kept.outdated) {
      clearTimeout(kept.timer);
      throw staleVersion(null);
    }
    try {
      const result = await bringBack(kept.data as UndoData[K]);
      clearTimeout(kept.timer);
      return result;
    } catch (error) {
      // An answer like "no longer possible" is final. A limit is not: it says how to make room. Nor is a rehearsal that is in
      // the way. After those, and after anything else, the person can try again.
      if (error instanceof AppError && !CAN_CHANGE.has(error.code))
        clearTimeout(kept.timer);
      else this.kept.set(undoId, kept);
      throw error;
    }
  }

  /**
   * What these undos would bring back has been changed since, by the person whose word it is. The database cannot tell: an
   * answer that was taken back leaves the same nothing as before. 409 says so, where forget() would make it "too late".
   * An undo that the person can use themselves stays: they take back their own word.
   */
  outdate(changed: Partial<UndoSubject>): void {
    for (const kept of this.kept.values())
      if (
        kept.by !== kept.subject.memberId &&
        isSame({ ...kept.subject, ...changed }, kept.subject)
      )
        kept.outdated = true;
  }

  /**
   * Somebody deleted the reason they once gave for not coming to this rehearsal. The rest of what a set time replaced is the word
   * of others too and stays.
   */
  removeNote(rehearsalId: string, memberId: string): void {
    for (const { kind, subject, data } of this.kept.values()) {
      if (kind !== 'set-time' || subject.rehearsalId !== rehearsalId) continue;
      const { before } = data as UndoData['set-time'];
      for (const reply of before?.replies ?? [])
        if (reply.memberId === memberId) reply.note = '';
    }
  }

  /**
   * Parts have other names in this club now. A deleted song comes back with these. What else has a part in it would bring it back
   * under the old name, beside the new one: 409 says so.
   */
  renameParts(workspaceId: string, names: PartNames): void {
    for (const kept of this.kept.values()) {
      if (kept.subject.workspaceId !== workspaceId) continue;
      if (kept.kind === 'gear' || kept.kind === 'removed-parts')
        kept.outdated = true;
      if (kept.kind === 'deleted-song') {
        const { song } = kept.data as UndoData['deleted-song'];
        song.parts = asJson(
          renameSongParts(parseParts(song.parts), names),
        ) as typeof song.parts;
      }
    }
  }

  /**
   * The person left the club or the show, or the show or the club is gone. `except`: a kind that stays although it has words of
   * theirs, for when somebody removed them: it leaves out whoever is not in the show when it is used.
   */
  forget(gone: Partial<UndoSubject>, except?: keyof UndoData): void {
    const { memberId, ...place } = gone;
    for (const [id, { kind, subject, about }] of this.kept) {
      const isAbout =
        kind !== except &&
        memberId !== undefined &&
        about.includes(memberId) &&
        isSame({ ...subject, ...place }, subject);
      if (isAbout || isSame({ ...subject, ...gone }, subject)) this.drop(id);
    }
  }

  onModuleDestroy(): void {
    for (const id of [...this.kept.keys()]) this.drop(id);
  }

  private drop(id: string): void {
    clearTimeout(this.kept.get(id)?.timer);
    this.kept.delete(id);
  }
}

const isSame = (a: UndoSubject, b: UndoSubject): boolean =>
  a.workspaceId === b.workspaceId &&
  a.spaceId === b.spaceId &&
  a.memberId === b.memberId &&
  a.rehearsalId === b.rehearsalId &&
  a.songId === b.songId;

export const isMoved = (a: TimeAndPlace, b: TimeAndPlace): boolean =>
  a.startsAt.getTime() !== b.startsAt.getTime() ||
  a.endsAt.getTime() !== b.endsAt.getTime() ||
  a.location !== b.location;
