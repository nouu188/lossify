import type { SongDto, SpaceMemberDto, UpdateSongInput } from "@/contracts/api"
import { tempoText } from "@/contracts/logic"
import { isApiError } from "@/lib/problem"
import type { TextsOf } from "@/texts/packs"

/**
 * The editable part of a song. Saving replaces all of it, so every caller starts from here. The cover is left
 * out on purpose: the server keeps the current one, and a derived cover does not turn into a chosen one.
 */
export function toFormValues(song: SongDto): UpdateSongInput {
  return {
    version: song.version,
    title: song.title,
    artist: song.artist,
    recordingUrl: song.recordingUrl,
    durationSec: song.durationSec,
    recordingTone: song.recordingTone,
    chartUrl: song.chartUrl,
    tone: song.tone,
    toneChange: song.toneChange,
    tempo: song.tempo,
    meter: song.meter,
    notes: song.notes,
    parts: song.parts.map((p) => ({
      id: p.id,
      name: p.name,
      memberIds: [...p.memberIds],
    })),
  }
}

/** The newer version a conflict answer carries. */
export function newerSong(error: unknown): SongDto | null {
  if (!isApiError(error)) return null
  const current = error.problem?.current
  return current && typeof current === "object" && "version" in current
    ? (current as SongDto)
    : null
}

/** What someone typed, as text to paste elsewhere when it can no longer be saved. */
export function plainText(
  { songForm: words }: TextsOf<"show">,
  values: UpdateSongInput,
  members: SpaceMemberDto[]
): string {
  const names = new Map(members.map((m) => [m.memberId, m.name]))
  const lines = [
    values.title,
    values.artist,
    values.tone &&
      words.copy.key({ key: values.tone, change: values.toneChange }),
    tempoText({ tempo: values.tempo ?? null, meter: values.meter ?? null }),
    ...values.parts.map((part) =>
      words.copy.part({
        part: part.name,
        people: part.memberIds.flatMap((id) => names.get(id) ?? []),
      })
    ),
    values.notes,
  ]
  return lines.filter(Boolean).join("\n")
}
