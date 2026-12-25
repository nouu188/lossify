import { Trash2 } from "lucide-react"
import { useState, type ReactElement, type ReactNode } from "react"
import { Link, useParams } from "react-router-dom"

import { useListMembersQuery } from "@/app/api/endpoints/workspace"
import { useSession } from "@/app/session/use-session"
import { MemberAvatar } from "@/components/shared/member-avatar"
import { SEARCH_FROM } from "@/components/shared/search-field"
import { SteadyBox } from "@/components/shared/steady-box"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import type { MemberDto, SongPart, SpaceMemberDto } from "@/contracts/api"
import { normalizeText } from "@/contracts/logic"
import { mergePeople } from "@/lib/merge-people"
import { isSecondClick } from "@/lib/second-click"
import {
  clubPlayers,
  groupForStretch,
  groupPeople,
  rankPeople,
  type PeopleGroup,
  type RankedPerson,
} from "@/pages/song/edit/rank-people"
import { useTexts } from "@/texts"
import type { TextsOf } from "@/texts/packs"

type Parts = Pick<SongPart, "name" | "memberIds">[]
type Words = TextsOf<"show">["song"]["cast"]

/**
 * Who is on a part. People who can play it come first, then those on the fewest songs. `onClose` reports the
 * final choice, and only when there is a change, so callers that save at once send one request, not one per tap.
 * With `oneTap` an empty part needs a single one: most parts have one person.
 */
export function PeoplePicker({
  trigger,
  children,
  part,
  value,
  onChange,
  onClose,
  onNewcomer,
  onRemovePart,
  oneTap = false,
  isStretch = false,
  members,
  without,
  songs,
  songParts,
  meId,
}: {
  trigger: ReactElement
  /** Content of the trigger. */
  children: ReactNode
  part: string
  value: string[]
  onChange?: (next: string[]) => void
  onClose?: (final: string[]) => void
  /** Somebody of the club who is not in the show. Offered only when nobody in the show can play the part. */
  onNewcomer?: (person: MemberDto) => void
  /** The part itself goes from the song, whoever is on it. Missing where the song does not have it. */
  onRemovePart?: () => void
  /** While nobody is on the part, a tap on a name is the final choice and closes the list. */
  oneTap?: boolean
  /** It is about a stretch of the recording, "Verse 2", which anybody in the show can take. */
  isStretch?: boolean
  members: SpaceMemberDto[]
  /** Whose place this is about: offered neither from the show nor from the club. */
  without?: string
  /** The songs that count as work: the show's lineup. */
  songs: { parts: Parts }[]
  /** All parts of the song this is about. */
  songParts: Parts
  meId: string | null
}) {
  const t = useTexts("show")
  const words = t.song.cast
  const { spaceId } = useParams()
  const [query, setQuery] = useState("")
  const [open, setOpen] = useState(false)
  // Sorted when the list opens, so rows do not jump while someone is ticking them.
  const [opened, setOpened] = useState<{
    value: string[]
    groups: PeopleGroup[]
  }>({ value, groups: [] })
  // `value` can change while the list is open: someone else is casting too. Only this person's ticks go on top of it.
  const [ticks, setTicks] = useState({ before: value, after: value })
  const chosen = mergePeople(ticks.before, ticks.after, value)
  const [several, setSeveral] = useState(false)
  // Decided when the list opens too: it stays the same list when somebody else fills the place meanwhile.
  const takesOne = oneTap && !several && opened.value.length === 0

  const groups = opened.groups
    .map((group) => ({
      ...group,
      people: group.people.filter((p) =>
        normalizeText(p.name).includes(normalizeText(query))
      ),
    }))
    .filter((group) => group.people.length > 0)
  const shown = groups.flatMap((group) => group.people)
  const everybody = opened.groups.flatMap((group) => group.people)
  const nobodyElse = shown.every((p) => p.memberId === meId)

  const start = () => {
    const others = members.filter((m) => m.memberId !== without)
    const groups = isStretch
      ? groupForStretch(others, songParts, value)
      : groupPeople(
          rankPeople({ members: others, part, songParts, songs }),
          value
        )
    setQuery("")
    setOpened({ value, groups })
    setTicks({ before: value, after: value })
    setSeveral(false)
  }
  const changeOpen = (next: boolean, reason?: string) => {
    setOpen(next)
    if (next) start()
    // Escape: as if nothing had been ticked.
    else if (reason === "escape-key") {
      if (ticks.after !== ticks.before) onChange?.(opened.value)
    } else if (
      chosen.length !== value.length ||
      chosen.some((id) => !value.includes(id))
    )
      onClose?.(chosen)
  }
  const putThere = (memberId: string) => {
    setOpen(false)
    onClose?.(mergePeople([], [memberId], value))
  }
  const toggle = (memberId: string, on: boolean) => {
    const next = on
      ? [...chosen, memberId]
      : chosen.filter((id) => id !== memberId)
    setTicks({ before: value, after: next })
    onChange?.(next)
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next, { reason }) => changeOpen(next, reason)}
    >
      <PopoverTrigger render={trigger}>{children}</PopoverTrigger>
      <PopoverContent
        align="start"
        // The video is over the stretches, and nothing may cover it: beside them, wherever there is room.
        side={isStretch ? "inline-end" : "bottom"}
        collisionAvoidance={
          isStretch
            ? { side: "flip", align: "shift", fallbackAxisSide: "end" }
            : undefined
        }
        className="w-80 p-2"
      >
        <PopoverTitle className="px-2 pt-1 font-semibold">
          {words.whoIsOn({ part })}
        </PopoverTitle>
        {everybody.length >= SEARCH_FROM && (
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return
              event.preventDefault()
              // Type a few letters, Enter, the next name. Enter once more and it is done.
              if (query.trim() === "") changeOpen(false)
              else if (shown.length > 0 && takesOne) putThere(shown[0].memberId)
              else if (shown.length > 0) {
                if (!chosen.includes(shown[0].memberId))
                  toggle(shown[0].memberId, true)
                setQuery("")
              }
            }}
            placeholder={words.search}
            aria-label={words.search}
            autoComplete="off"
            // With little room the list gives way, not the field.
            className="shrink-0"
          />
        )}
        <SteadyBox
          isHeld={query !== ""}
          className="max-h-78 min-h-[min(9rem,17dvh)] space-y-3"
        >
          {onNewcomer &&
            query === "" &&
            part !== "" &&
            !everybody.some((p) => p.canPlay) && (
              <ClubPlayers
                part={part}
                inShow={members}
                without={without}
                onPick={(person) => {
                  setOpen(false)
                  onNewcomer(person)
                }}
              />
            )}
          {groups.map((group) => (
            <section key={group.kind} aria-label={words.groups[group.kind]}>
              <GroupTitle>{words.groups[group.kind]}</GroupTitle>
              <ul>
                {group.people.map((person) => {
                  const member = members.find(
                    (m) => m.memberId === person.memberId
                  )
                  const label = (
                    <PersonLabel
                      name={person.name}
                      isMe={person.memberId === meId}
                      avatarUrl={member?.avatarUrl}
                      detail={
                        isStretch
                          ? partsOf(person, member)
                          : detailOf(words, person)
                      }
                    />
                  )
                  return (
                    <li key={person.memberId}>
                      {takesOne ? (
                        <button
                          type="button"
                          className={ROW}
                          onClick={(event) => {
                            if (!isSecondClick(event)) putThere(person.memberId)
                          }}
                        >
                          {label}
                        </button>
                      ) : (
                        <label className={ROW}>
                          {label}
                          <Checkbox
                            checked={chosen.includes(person.memberId)}
                            onCheckedChange={(on: boolean) =>
                              toggle(person.memberId, on)
                            }
                          />
                        </label>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
          {nobodyElse && (
            <div className="grid justify-items-start gap-2 px-2 pb-2">
              <p className="text-muted-foreground">
                {query ? words.noSuchName : words.onlyFromShow}
              </p>
              {/* Everybody can share out the stretches, but only admins add people. */}
              {!isStretch && (
                <Button
                  variant="outline"
                  size="sm"
                  nativeButton={false}
                  // Closed first, so what is ticked is reported before the page changes.
                  render={
                    <Link
                      to={`/app/shows/${spaceId}/people`}
                      onClick={() => changeOpen(false)}
                    />
                  }
                >
                  {words.addToShow}
                </Button>
              )}
            </div>
          )}
        </SteadyBox>
        {takesOne ? (
          <Button
            variant="ghost"
            onClick={(event) => {
              if (!isSecondClick(event)) setSeveral(true)
            }}
          >
            {words.several}
          </Button>
        ) : (
          <Button
            onClick={(event) => {
              // "Choose several" was here a moment ago.
              if (!isSecondClick(event)) changeOpen(false)
            }}
          >
            {t.common.done}
          </Button>
        )}
        {onRemovePart && (
          // Not one of the people, and not what one came for: apart from both.
          <div className="-mx-2 border-t px-2 pt-2">
            <Button
              variant="ghost"
              className="w-full justify-start px-2 font-normal has-data-[icon=inline-start]:pl-2"
              onClick={(event) => {
                if (isSecondClick(event)) return
                // What is ticked goes with the part.
                setOpen(false)
                onRemovePart()
              }}
            >
              <Trash2 data-icon="inline-start" aria-hidden="true" />
              {words.removePart}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}

const ROW =
  "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-muted"

function GroupTitle({ children }: { children: ReactNode }) {
  return (
    <h3 className="px-2 pb-0.5 text-xs font-medium text-muted-foreground">
      {children}
    </h3>
  )
}

function PersonLabel({
  name,
  isMe = false,
  avatarUrl,
  detail,
}: {
  name: string
  isMe?: boolean
  avatarUrl: string | null | undefined
  detail: string
}) {
  const t = useTexts()
  return (
    <>
      <MemberAvatar name={name} avatarUrl={avatarUrl} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">
          {name}
          {isMe && ` ${t.common.you}`}
        </span>
        <span className="block text-xs text-muted-foreground">{detail}</span>
      </span>
    </>
  )
}

/** "Plays Bass, 2 songs" */
const detailOf = (words: Words, { alsoOn, songs }: RankedPerson): string =>
  words.detail({
    alsoOn,
    songs,
  })

/** What they do in this song, or else what they can do. */
const partsOf = (
  { alsoOn }: RankedPerson,
  member: SpaceMemberDto | undefined
): string =>
  (alsoOn.length > 0 ? alsoOn : (member?.capabilities ?? [])).join(", ")

/** One tap puts them in the show and on the part. */
function ClubPlayers({
  part,
  inShow,
  without,
  onPick,
}: {
  part: string
  inShow: SpaceMemberDto[]
  without: string | undefined
  onPick: (person: MemberDto) => void
}) {
  const words = useTexts("show").song.cast
  const { workspaceId, seesMembers } = useSession()
  const { data } = useListMembersQuery(workspaceId ?? "", {
    skip: workspaceId === null || !seesMembers,
  })
  if (!data) return null
  const known = inShow.map((p) => p.memberId)
  const people = clubPlayers(data, without ? [...known, without] : known, part)
  if (people.length === 0)
    return (
      <p className="px-2">
        {words.nobodyInClub({ part, another: without !== undefined })}
      </p>
    )
  return (
    <section aria-label={words.fromClub}>
      <GroupTitle>{words.fromClub}</GroupTitle>
      <ul>
        {people.map((person) => (
          <li key={person.id}>
            <button
              type="button"
              className={ROW}
              onClick={() => onPick(person)}
            >
              <PersonLabel
                name={person.name}
                avatarUrl={person.avatarUrl}
                detail={words.fromClubWhy({ part })}
              />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
