import { Autocomplete } from "@base-ui/react/autocomplete"
import {
  CalendarPlus,
  Moon,
  Music,
  Search,
  SquarePen,
  Sun,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react"
import { useState, type ReactNode } from "react"
import { useNavigate } from "react-router-dom"

import { useSearchSongsQuery } from "@/app/api/endpoints/songs"
import { useListSpacesQuery } from "@/app/api/endpoints/spaces"
import { useSession } from "@/app/session/use-session"
import { useTheme } from "@/components/theme-provider"
import { CoverThumb } from "@/components/shared/cover-thumb"
import { MemberAvatar } from "@/components/shared/member-avatar"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { normalizeText } from "@/contracts/logic"
import { useDelayed } from "@/hooks/use-delayed"
import { useFormat } from "@/hooks/use-format"
import { useClubTabs, useNavItems } from "@/layouts/nav-items"
import { peopleNamed } from "@/layouts/people-named"
import {
  usePeopleToFind,
  type PersonToFind,
} from "@/layouts/use-people-to-find"
import { useTexts } from "@/texts"

interface Entry {
  id: string
  label: string
  /** Which one of several with this name it is. On a phone it stands under the label, so that neither is cut short. */
  detail?: string
  icon: ReactNode
  run: () => void
}
interface EntryGroup {
  value: string
  items: Entry[]
}

const MIN_SEARCH = 2
const SEARCH_DELAY_MS = 200
const entryIcon = (Icon: LucideIcon) => (
  <Icon className="size-5 text-muted-foreground" aria-hidden="true" />
)

/** Ctrl K: go to a page, a person, a show or a song in the club, or do a quick thing. Accents are optional. */
export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const t = useTexts()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-[12dvh] max-h-[76dvh] max-w-xl translate-y-0 grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden p-0 sm:p-0"
      >
        <DialogTitle className="sr-only">{t.frame.search.title}</DialogTitle>
        <Palette onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function Palette({ onDone }: { onDone: () => void }) {
  const t = useTexts()
  const words = t.frame.search
  const [query, setQuery] = useState("")
  const search = query.trim()
  const songSearch = useDelayed(search, SEARCH_DELAY_MS)
  const navigate = useNavigate()
  const navItems = useNavItems()
  const clubTabs = useClubTabs()
  const { resolvedTheme, setTheme } = useTheme()
  const { workspaceId, isClubAdmin, canInvite } = useSession()
  const wid = workspaceId ?? ""
  const format = useFormat()
  const { data: shows = [] } = useListSpacesQuery(wid, { skip: !wid })
  const { data: songs, isFetching } = useSearchSongsQuery(
    { wid, q: songSearch, scope: "club" },
    { skip: !wid || songSearch.length < MIN_SEARCH }
  )
  const { people, isLoading: peopleLoading } = usePeopleToFind(shows)
  const searching =
    peopleLoading ||
    (search.length >= MIN_SEARCH && (search !== songSearch || isFetching))

  const go = (to: string) => () => {
    navigate(to)
    onDone()
  }
  const typed = normalizeText(search)
  /** "clb" is how a Vietnamese club writes itself, and the names of its pages have it in full. */
  const inFull = typed.replace(/\bclb\b/, "cau lac bo")
  const matches = (label: string) => {
    const name = normalizeText(label)
    return name.includes(typed) || name.includes(inFull)
  }
  /** Where the person's row is: in their next show, else in the club. */
  const rowOf = ({ id, name, shows: [show] }: PersonToFind) =>
    show
      ? `/app/shows/${show.id}/people?person=${id}`
      : `/app/club/people?find=${encodeURIComponent(name)}#members`

  const groups: EntryGroup[] = [
    {
      value: words.goTo,
      items: [
        ...navItems,
        // Only for a search: without one the short list of pages is what helps.
        ...(search ? clubTabs : []).map((tab) => ({
          ...tab,
          label: words.club[tab.page],
          icon: Users,
        })),
      ]
        .filter((item) => matches(item.label))
        .map((item) => ({
          id: item.label,
          label: item.label,
          icon: entryIcon(item.icon),
          run: go(item.to),
        })),
    },
    {
      value: t.common.pages.people,
      // Without a search the short list of pages is what helps, here too.
      items: (search ? peopleNamed(search, people) : [])
        .slice(0, 8)
        .map((person) => ({
          id: person.id,
          label: person.name,
          detail: person.shows.map((show) => show.name).join(", "),
          icon: (
            <MemberAvatar
              name={person.name}
              avatarUrl={person.avatarUrl}
              size="sm"
            />
          ),
          run: go(rowOf(person)),
        })),
    },
    {
      value: t.common.pages.shows,
      items: shows
        .filter((show) => matches(show.name))
        .slice(0, 6)
        .map((show) => ({
          id: show.id,
          label: show.name,
          detail: format.fullDate(show.eventAt),
          icon: <CoverThumb cover={show.cover} size="xs" />,
          run: go(`/app/shows/${show.id}`),
        })),
    },
    {
      value: words.songs,
      items: (search.length < MIN_SEARCH ? [] : (songs?.club ?? [])).map(
        (song) => ({
          id: song.songId,
          label: song.title,
          detail: [song.artist, song.spaceName].filter(Boolean).join(", "),
          icon: entryIcon(Music),
          run: go(`/app/shows/${song.spaceId}/songs/${song.songId}`),
        })
      ),
    },
    {
      value: words.actions,
      items: [
        {
          id: "free-time",
          label: words.freeTime,
          icon: entryIcon(CalendarPlus),
          run: go("/app/me#free-time"),
        },
        ...(canInvite
          ? [
              {
                id: "invite",
                label: t.common.invitePeople,
                icon: entryIcon(UserPlus),
                run: go("/app/club/people#invite"),
              },
            ]
          : []),
        ...(isClubAdmin
          ? [
              {
                id: "post",
                label: words.post,
                icon: entryIcon(SquarePen),
                run: go("/app/club/people#invite"),
              },
            ]
          : []),
        {
          id: "theme",
          label: resolvedTheme === "dark" ? words.useLight : words.useDark,
          icon: entryIcon(resolvedTheme === "dark" ? Sun : Moon),
          run: () => {
            setTheme(resolvedTheme === "dark" ? "light" : "dark")
            onDone()
          },
        },
      ].filter((entry) => matches(entry.label)),
    },
  ].filter((group) => group.items.length > 0)

  return (
    <Autocomplete.Root
      open
      inline
      items={groups}
      filter={null}
      value={query}
      onValueChange={(value, details) => {
        // Choosing an entry runs it; its label must not land in the search field.
        if (details.reason !== "item-press") setQuery(value)
      }}
      itemToStringValue={(entry: Entry) => entry.label}
      autoHighlight="always"
      keepHighlight
    >
      <Autocomplete.InputGroup className="flex items-center gap-3 border-b px-4">
        <Search
          className="size-5 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
        <Autocomplete.Input
          aria-label={words.label}
          placeholder={words.placeholder}
          className="h-14 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
        <kbd className="text-xs text-muted-foreground max-md:hidden">Esc</kbd>
      </Autocomplete.InputGroup>
      <div className="overflow-y-auto overscroll-contain">
        <Autocomplete.Empty className="px-4 py-10 text-center text-sm text-muted-foreground empty:hidden">
          {searching ? (
            words.searching
          ) : (
            <>
              {words.nothing({ search })}
              <span className="mt-1 block">{words.nothingWhy}</span>
            </>
          )}
        </Autocomplete.Empty>
        <Autocomplete.List className="p-2 data-empty:p-0">
          {(group: EntryGroup) => (
            <Autocomplete.Group
              key={group.value}
              items={group.items}
              className="not-first:mt-2"
            >
              <Autocomplete.GroupLabel className="px-3 py-1.5 text-xs font-medium text-muted-foreground">
                {group.value}
              </Autocomplete.GroupLabel>
              <Autocomplete.Collection>
                {(entry: Entry) => (
                  <Autocomplete.Item
                    key={entry.id}
                    value={entry}
                    onClick={entry.run}
                    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 text-sm outline-none select-none data-highlighted:bg-muted"
                  >
                    <span className="flex w-6 shrink-0 justify-center">
                      {entry.icon}
                    </span>
                    <span className="grid min-w-0 flex-1 items-baseline gap-x-4 md:grid-cols-[minmax(0,auto)_minmax(0,1fr)]">
                      <span className="font-medium max-md:line-clamp-2 max-md:wrap-break-word md:truncate">
                        {entry.label}
                      </span>
                      {entry.detail && (
                        <span className="text-muted-foreground max-md:line-clamp-2 max-md:wrap-break-word md:truncate md:text-right">
                          {entry.detail}
                        </span>
                      )}
                    </span>
                  </Autocomplete.Item>
                )}
              </Autocomplete.Collection>
            </Autocomplete.Group>
          )}
        </Autocomplete.List>
      </div>
    </Autocomplete.Root>
  )
}
