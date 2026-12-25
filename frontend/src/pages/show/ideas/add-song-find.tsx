import { Autocomplete } from "@base-ui/react/autocomplete"
import { Check, Link2, Loader2, Plus, Search, X } from "lucide-react"
import { useEffect, useRef } from "react"

import {
  useLazyLookupSongQuery,
  useListSongsQuery,
  useSearchSongsQuery,
} from "@/app/api/endpoints/songs"
import { useSession } from "@/app/session/use-session"
import { CoverThumb } from "@/components/shared/cover-thumb"
import { ToneShift } from "@/components/shared/tone-shift"
import { Skeleton } from "@/components/ui/skeleton"
import { LIMITS } from "@/contracts/constants"
import { parseRecording } from "@/contracts/links"
import { useDelayed } from "@/hooks/use-delayed"
import { useOnline } from "@/hooks/use-online"
import { fieldErrors, fieldMessage, problemMessage } from "@/lib/problem"
import type { AddedSong } from "@/pages/show/ideas/add-song-details"
import {
  findLink,
  groupResults,
  trackFields,
  typedOption,
  type OptionGroup,
  type SongOption,
} from "@/pages/show/ideas/song-options"
import { useTexts } from "@/texts"

/** Waits for a pause between words: the public catalogue allows the whole club only a few searches a minute. */
const SEARCH_DELAY_MS = 650
const FIELD_ID = "add-song-query"

type Choice = Pick<SongOption, "song" | "existingId">

/** One field for a name or a link. The typed text is always the first choice, so Enter works before any answer. */
export function FindSong({
  spaceId,
  query,
  onQueryChange,
  added,
  onChoose,
}: {
  spaceId: string
  query: string
  onQueryChange: (query: string) => void
  /** Confirms the song added just before this one. */
  added: AddedSong | null
  onChoose: (choice: Choice) => void
}) {
  const t = useTexts("show")
  const words = t.ideas.search
  const { workspaceId } = useSession()
  const wid = workspaceId ?? ""
  const online = useOnline()
  const { data: showSongs = [] } = useListSongsQuery(spaceId)

  const text = query.trim()
  const link = findLink(text)
  const wanted = link ? "" : text.slice(0, LIMITS.searchMax)
  const term = useDelayed(wanted, SEARCH_DELAY_MS)
  const searching = wanted.length >= LIMITS.searchMin
  const search = useSearchSongsQuery(
    { wid, q: term },
    { skip: !wid || !searching || term.length < LIMITS.searchMin }
  )

  const [lookup, lookupState] = useLazyLookupSongQuery()
  /** The link whose title is on its way. Whatever the person does in the meantime wins. */
  const awaited = useRef<string | null>(null)
  useEffect(() => () => void (awaited.current = null), [])

  const type = async (value: string) => {
    onQueryChange(value)
    const url = findLink(value)
    awaited.current = url
    if (!url || !parseRecording(url)) return
    const track = await lookup({ wid, url }, true)
      .unwrap()
      .catch(() => null)
    if (track && awaited.current === url) onChoose({ song: trackFields(track) })
  }

  // The last results stay while the next ones load.
  const results = searching
    ? (search.currentData ?? (search.isFetching ? search.data : undefined))
    : undefined
  const found = results ? groupResults(words, results, showSongs) : []
  const groups: OptionGroup[] = text
    ? [
        { label: words.typed, items: [typedOption(words, text, link)] },
        ...found,
      ]
    : []
  const failed = searching && (search.isError || !online) && !results
  const loading = searching && !results && !failed
  const reading = link !== null && lookupState.isFetching
  const count = found.reduce((sum, group) => sum + group.items.length, 0)

  const notice = () => {
    if (reading) return words.reading
    if (link && !parseRecording(link)) return words.onlyOutside
    if (link && lookupState.isError && lookupState.originalArgs?.url === link) {
      const { url } = fieldErrors(lookupState.error)
      return url
        ? fieldMessage(t, url)
        : problemMessage(lookupState.error, words.notRead)
    }
    if (failed) return online ? words.failed : words.offline
    if (results && !results.catalogAvailable) return words.busy
    if (results && !search.isFetching && count === 0) return words.nothing
    return null
  }
  const message = notice()

  return (
    <Autocomplete.Root
      open
      inline
      items={groups}
      filter={null}
      value={query}
      onValueChange={(value, details) => {
        // Choosing a song must not put its name in the field.
        if (details.reason !== "item-press") void type(value)
      }}
      itemToStringValue={(option: SongOption) => option.title}
      autoHighlight="always"
      keepHighlight
    >
      <div className="grid shrink-0 gap-2 px-5 pb-4 md:px-6">
        <label htmlFor={FIELD_ID} className="text-sm font-medium">
          {words.label}
        </label>
        <Autocomplete.InputGroup className="flex h-12 items-center gap-3 rounded-lg border border-input px-3 focus-within:border-foreground focus-within:ring-2 focus-within:ring-foreground">
          {reading ||
          (searching && !failed && (search.isFetching || term !== wanted)) ? (
            <Loader2
              className="size-5 shrink-0 animate-spin text-muted-foreground"
              aria-hidden="true"
            />
          ) : (
            <Search
              className="size-5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          )}
          <Autocomplete.Input
            id={FIELD_ID}
            autoFocus
            autoComplete="off"
            enterKeyHint="go"
            onFocus={(event) => event.target.select()}
            className="h-full w-full min-w-0 bg-transparent text-base outline-none"
          />
          <Autocomplete.Clear
            aria-label={words.clear}
            className="-mr-1.5 grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground pointer-coarse:-mr-3 pointer-coarse:size-11"
          >
            <X className="size-4" aria-hidden="true" />
          </Autocomplete.Clear>
        </Autocomplete.InputGroup>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(1rem+env(safe-area-inset-bottom))] md:px-4">
        {!text && (
          <div className="grid gap-2 px-2 pb-4 text-muted-foreground">
            {added && (
              <p
                role="status"
                className="flex items-center gap-2 font-medium text-foreground"
              >
                <Check
                  className="size-5 shrink-0 text-success-text"
                  aria-hidden="true"
                />
                {t.ideas.added(added)}
              </p>
            )}
            <p className="text-pretty">{words.hint}</p>
          </div>
        )}
        <Autocomplete.List className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {(group: OptionGroup) => (
            <Autocomplete.Group key={group.label} items={group.items}>
              <Autocomplete.GroupLabel
                className={
                  group.label === words.typed
                    ? "sr-only"
                    : "px-2 pb-1 text-sm font-semibold"
                }
              >
                {group.label}
              </Autocomplete.GroupLabel>
              <Autocomplete.Collection>
                {(option: SongOption) => (
                  <OptionRow
                    key={option.id}
                    option={option}
                    isLink={link !== null}
                    onChoose={onChoose}
                  />
                )}
              </Autocomplete.Collection>
            </Autocomplete.Group>
          )}
        </Autocomplete.List>
        {loading && (
          <div className="grid gap-3 px-2 pt-4" aria-hidden="true">
            {[0, 1, 2].map((row) => (
              <Skeleton key={row} className="h-10 bg-accent" />
            ))}
          </div>
        )}
        <Autocomplete.Status
          className={
            message
              ? "px-2 pt-3 text-sm text-pretty text-muted-foreground"
              : "sr-only"
          }
        >
          {message ?? (results && words.found(count))}
        </Autocomplete.Status>
      </div>
    </Autocomplete.Root>
  )
}

function OptionRow({
  option,
  isLink,
  onChoose,
}: {
  option: SongOption
  isLink: boolean
  onChoose: (choice: Choice) => void
}) {
  const Icon = isLink ? Link2 : Plus
  return (
    <Autocomplete.Item
      value={option}
      onClick={() => onChoose(option)}
      className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg px-2 py-2 outline-none select-none data-highlighted:bg-accent"
    >
      {option.cover ? (
        <CoverThumb cover={option.cover} size="sm" />
      ) : (
        <span className="grid size-10 shrink-0 place-items-center rounded-cover bg-ink/15 text-ink-text">
          <Icon className="size-5" aria-hidden="true" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{option.title}</span>
        <span className="block truncate text-sm text-muted-foreground">
          {option.detail}
        </span>
      </span>
      {option.song.tone && (
        <ToneShift
          from={option.song.tone}
          to={option.song.toneChange}
          className="shrink-0"
        />
      )}
    </Autocomplete.Item>
  )
}
