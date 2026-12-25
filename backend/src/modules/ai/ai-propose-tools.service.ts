import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { parseStringArray } from '../../common/json-columns';
import { textsFor } from '../../common/texts';
import type { ServerTexts } from '../../common/texts';
import {
  LIMITS,
  createRehearsalSchema,
  createSongSchema,
} from '../../contracts/api';
import type {
  LineupSection,
  RehearsalWarning,
  SongDto,
  SongPart,
} from '../../contracts/api';
import {
  DAY,
  MINUTE,
  calledMemberIds,
  canPlayPart,
  insertSong,
  isFinalized,
  isVoicePart,
  lineupNumbers,
  moveSong,
  rehearsalWarnings,
  songDedupeKey,
  tempoText,
  zonedParts,
  zonedToInstant,
} from '../../contracts/logic';
import { AiLookupService, ToolError, sameText } from './ai-lookup.service';
import type { ShowData, ToolRun } from './ai-lookup.service';
import type { ToolInput } from './ai-prompt';
import { AiProposalsService, lineupMark } from './ai-proposals.service';
import type { ProposalChange, ProposalPreview } from './ai-proposals.service';

type Words = ServerTexts['suggestion'];

const NAMES_SHOWN = 5;
/** More cards than this under one answer is not something a person reads. */
const MAX_PER_ANSWER = 6;

/**
 * The tools that prepare a change. Each checks what the person may do, works out before and after, and
 * stores a suggestion. Its text is for the person, in the language on their screen and with real names; the model only
 * hears that it is ready.
 */
@Injectable()
export class AiProposeToolsService {
  constructor(
    private readonly lookup: AiLookupService,
    private readonly proposals: AiProposalsService,
  ) {}

  async song(run: ToolRun, input: ToolInput<'propose_song'>) {
    const show = await this.lookup.show(run, input.show);
    const source = input.copy_from
      ? await this.lookup.song(run, input.copy_from)
      : null;
    const title = source?.song.title ?? run.names.showNames(input.title);
    const artist =
      source?.song.artist ?? run.names.showNames(input.artist ?? '');
    const same = show.songs.filter((s) => sameText(s.title, title));
    const key = songDedupeKey(title, artist);
    const twin = same.find((s) => songDedupeKey(s.title, s.artist) === key);
    if (twin) {
      throw new ToolError(
        `This song is already in the show: ${run.codes.of('song', twin.id)}, ${isFinalized(show.lineup, twin.id) ? 'in the setlist' : 'in Ideas'}.`,
      );
    }
    const song = createSongSchema.parse({
      title,
      artist,
      recordingUrl: source?.song.recordingUrl,
      durationSec: source?.song.durationSec,
      recordingTone: source?.song.recordingTone,
      chartUrl: source?.song.chartUrl,
      tone: input.key ?? source?.song.tone,
      toneChange: input.key ? null : source?.song.toneChange,
      tempo: source?.song.tempo,
      meter: source?.song.meter,
    });
    const tempo = tempoText(song);
    const t = wordsFor(run);
    return this.propose(
      run,
      show,
      { kind: 'song', input: song },
      {
        title: t.addSong(song.title),
        changes: [
          added(t.song, [song.title, song.artist].filter(Boolean).join(' · ')),
          ...(song.tone ? [added(t.key, song.tone)] : []),
          ...(tempo ? [added(t.tempo, tempo)] : []),
          ...(song.recordingUrl && source
            ? [added(t.recording, t.fromShow(source.show.access.space.name))]
            : []),
        ],
        warnings: same.map(({ title, artist }) =>
          t.songExists({ song: title, artist }),
        ),
      },
    );
  }

  async move(run: ToolRun, input: ToolInput<'propose_move'>) {
    const { show, song } = await this.lookup.song(run, input.song);
    assertManager(show);
    const section = show.lineup.find((s) =>
      sameText(s.name, run.names.showNames(input.section)),
    );
    if (!section) {
      throw new ToolError(
        'There is no section with this name. get_show lists the sections; a show admin can add one on the Setlist page.',
      );
    }
    const others = section.songIds.filter((id) => id !== song.id);
    const target = {
      songId: song.id,
      sectionId: section.id,
      index: Math.min((input.position ?? Infinity) - 1, others.length),
    };
    const known = isFinalized(show.lineup, song.id);
    const next = known
      ? moveSong(show.lineup, song.id, target.sectionId, target.index)
      : insertSong(show.lineup, song.id, target.sectionId, target.index);
    if (lineupMark(next) === lineupMark(show.lineup))
      throw new ToolError('The song is already in this place.');
    const t = wordsFor(run);
    const place = placeOf(next, song.id);
    return this.propose(
      run,
      show,
      { kind: 'move', lineup: show.storedLineupMark, input: target },
      {
        title: known
          ? t.moveSong({ song: song.title, n: place.n })
          : t.toLineup(song.title),
        changes: [
          {
            label: t.place,
            before: known ? t.placeIn(placeOf(show.lineup, song.id)) : t.ideas,
            after: t.placeIn(place),
          },
        ],
        warnings: [],
      },
    );
  }

  async part(run: ToolRun, input: ToolInput<'propose_part'>) {
    const { show, song } = await this.lookup.song(run, input.song);
    assertManager(show);
    const add = this.lookup.members(run, show, input.add ?? []);
    const remove = this.lookup.members(run, show, input.remove ?? []);
    const wanted = run.names.showNames(input.part);
    const vocabulary = parseStringArray(run.workspace.parts);
    const current = song.parts.find((p) => sameText(p.name, wanted));
    const name =
      current?.name ?? vocabulary.find((name) => sameText(name, wanted));
    if (!name) {
      throw new ToolError(
        `The club has no part with this name. Its parts are: ${run.names.escapeCodes(vocabulary.join(', '))}.`,
      );
    }
    const before = current?.memberIds ?? [];
    const after = [
      ...new Set([...before.filter((id) => !remove.includes(id)), ...add]),
    ];
    if (after.join() === before.join())
      throw new ToolError('This would change nothing.');
    if (after.length > LIMITS.membersPerPart) {
      throw new ToolError(
        `A part can have at most ${LIMITS.membersPerPart} people. This would make it ${after.length}.`,
      );
    }
    const parts: SongPart[] = current
      ? song.parts.map((p) => (p === current ? { ...p, memberIds: after } : p))
      : [...song.parts, { id: randomUUID(), name, memberIds: after }];
    if (parts.length > LIMITS.partsPerSong) {
      throw new ToolError(
        `A song can have at most ${LIMITS.partsPerSong} parts, and this one has them all.`,
      );
    }
    const t = wordsFor(run);
    const names = (ids: string[]) =>
      ids.map((id) => run.names.name(id)).join(', ') || t.nobody;
    return this.propose(
      run,
      show,
      { kind: 'part', songId: song.id, version: song.version, parts },
      {
        title: t.changePart({ song: song.title, part: name }),
        changes: [
          {
            label: name,
            before: current ? names(before) : null,
            after: names(after),
          },
        ],
        warnings: add
          .filter((id) => {
            const member = show.members.find((m) => m.id === id);
            return !canPlayPart(member?.capabilities ?? [], name);
          })
          .map((id) => t.notListed({ name: run.names.name(id), part: name })),
      },
    );
  }

  async key(run: ToolRun, input: ToolInput<'propose_key'>) {
    const { show, song } = await this.lookup.song(run, input.song);
    const ownIdea =
      song.proposedBy?.memberId === run.member.id &&
      !isFinalized(show.lineup, song.id);
    if (!ownIdea) assertManager(show);
    const toneChange =
      input.key_change === undefined ? song.toneChange : input.key_change;
    if (song.tone === input.key && song.toneChange === toneChange)
      throw new ToolError('The song already has this key.');
    const t = wordsFor(run);
    return this.propose(
      run,
      show,
      {
        kind: 'key',
        songId: song.id,
        version: song.version,
        tone: input.key,
        toneChange,
      },
      {
        title: t.changeKey(song.title),
        changes: [
          { label: t.key, before: song.tone, after: input.key },
          ...(toneChange === song.toneChange
            ? []
            : [
                {
                  label: t.keyChange,
                  before: song.toneChange,
                  after: toneChange ?? t.noKeyChange,
                },
              ]),
        ],
        warnings: otherKeys(run, song, input.key),
      },
    );
  }

  async rehearsal(run: ToolRun, input: ToolInput<'propose_rehearsal'>) {
    const show = await this.lookup.show(run, input.show);
    assertManager(show);
    const start = zonedToInstant(
      input.date,
      input.start,
      run.workspace.timezone,
    ).getTime();
    const end = start + input.minutes * MINUTE;
    if (start < Date.now()) throw new ToolError('This time has passed.');
    const fullCast = input.whole_cast ?? false;
    const songs = (input.songs ?? []).map((code) => {
      const id = run.codes.id('song', code);
      if (!id || !isFinalized(show.lineup, id))
        throw new ToolError(`${code} is not in the setlist of this show.`);
      return show.songById.get(id) as SongDto;
    });
    if (!fullCast && songs.length === 0)
      throw new ToolError('Pick at least one song, or call the whole cast.');
    const rehearsal = createRehearsalSchema.parse({
      startsAt: new Date(start).toISOString(),
      endsAt: new Date(end).toISOString(),
      location: run.names.showNames(input.location),
      fullCast,
      songIds: [...new Set(songs.map((s) => s.id))],
    });
    const called = calledMemberIds(
      rehearsal,
      show.partsBySongId,
      show.members.map((m) => m.id),
    );
    const t = wordsFor(run);
    const from = zonedParts(start, run.workspace.timezone);
    const to = zonedParts(end, run.workspace.timezone);
    return this.propose(
      run,
      show,
      { kind: 'rehearsal', input: rehearsal },
      {
        title: t.planRehearsal(from),
        changes: [
          added(t.when, t.fromTo(from, to)),
          added(t.where, rehearsal.location),
          ...(songs.length > 0
            ? [added(t.songs, songs.map((s) => s.title).join(', '))]
            : []),
          added(
            t.called,
            fullCast ? t.wholeCast(called.length) : t.people(called.length),
          ),
        ],
        warnings: await this.rehearsalWarnings(run, show, {
          start,
          end,
          location: rehearsal.location,
          fullCast,
          songIds: rehearsal.songIds,
          calledMemberIds: called,
        }),
      },
    );
  }

  private async propose(
    run: ToolRun,
    show: ShowData,
    change: ProposalChange,
    preview: ProposalPreview,
  ) {
    if (run.proposals.length >= MAX_PER_ANSWER) {
      throw new ToolError(
        `One answer can prepare ${MAX_PER_ANSWER} suggestions. The person can ask for more after this.`,
      );
    }
    const proposal = await this.proposals.create(
      run,
      show.access.space.id,
      change,
      preview,
    );
    run.proposals.push(proposal);
    run.onProposal(proposal);
    return {
      suggestion: 'ready',
      note: 'The person sees it as a card with Apply and Discard. Nothing has changed yet.',
    };
  }

  private async rehearsalWarnings(
    run: ToolRun,
    show: ShowData,
    c: {
      start: number;
      end: number;
      location: string;
      fullCast: boolean;
      songIds: string[];
      calledMemberIds: string[];
    },
  ): Promise<string[]> {
    const { space } = show.access;
    const members = await this.lookup.freeTime(
      run,
      show,
      c.start - DAY,
      c.end + DAY,
    );
    const warnings = rehearsalWarnings(
      { ...c, spaceId: space.id },
      {
        others: await this.lookup.clubRehearsals(run.workspace.id, c),
        slotsByMember: Object.fromEntries(
          (members ?? []).map((m) => [
            m.memberId,
            m.slots.map((s) => ({
              start: Date.parse(s.startsAt),
              end: Date.parse(s.endsAt),
            })),
          ]),
        ),
        now: Date.now(),
        showAt: space.eventAt.getTime(),
      },
    );
    const allowed = await this.lookup.warningsFor(show, warnings);
    return allowed.flatMap((w) => warningText(run, w));
  }
}

const added = (label: string, after: string) => ({
  label,
  before: null,
  after,
});

const wordsFor = (run: ToolRun): Words => textsFor(run.language).suggestion;

function assertManager(show: ShowData): void {
  if (!show.access.canManage)
    throw new ToolError('Only show admins and club admins can change this.');
}

/** Where a song of the lineup stands, counted through the whole show. */
function placeOf(lineup: LineupSection[], songId: string) {
  const section = lineup.find((s) => s.songIds.includes(songId));
  return { section: section?.name ?? '', n: lineupNumbers(lineup)[songId] };
}

/** Singers who said that another key suits them. */
function otherKeys(run: ToolRun, song: SongDto, key: string): string[] {
  const singers = new Set(
    song.parts.filter((p) => isVoicePart(p.name)).flatMap((p) => p.memberIds),
  );
  return song.takes.flatMap(({ memberId, tone }) =>
    singers.has(memberId) && tone && tone !== key
      ? [wordsFor(run).otherKey({ name: run.names.name(memberId), key: tone })]
      : [],
  );
}

function warningText(run: ToolRun, warning: RehearsalWarning): string[] {
  const t = wordsFor(run);
  const people = (ids: string[]) => ({
    names: ids.slice(0, NAMES_SHOWN).map((id) => run.names.name(id)),
    more: Math.max(0, ids.length - NAMES_SHOWN),
  });
  switch (warning.type) {
    case 'double-booked':
      return [t.doubleBooked(people(warning.memberIds))];
    case 'location-busy':
      return [t.placeBusy];
    case 'not-free':
      return [t.notFree(people(warning.memberIds))];
    case 'after-show':
      return [t.afterShow];
    default:
      return [];
  }
}
