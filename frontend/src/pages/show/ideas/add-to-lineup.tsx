import { Link } from "react-router-dom"

import { api } from "@/app/api/base-api"
import {
  useFinalizeSongMutation,
  useUnfinalizeSongMutation,
} from "@/app/api/endpoints/songs"
import { useAppDispatch } from "@/app/hooks"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { LineupSection, SongDto } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { isAlreadyInLineup, isBecause } from "@/lib/problem"
import { useTexts } from "@/texts"

const ITEM = "min-h-9 px-2.5 pointer-coarse:min-h-11"

/** One tap when the lineup has one section; otherwise the sections to choose from. */
export function AddToLineup({
  song,
  sections,
}: {
  song: SongDto
  sections: LineupSection[]
}) {
  const t = useTexts("show")
  const words = t.ideas.toLineup
  const sid = song.spaceId
  const [finalize] = useFinalizeSongMutation()
  const [unfinalize] = useUnfinalizeSongMutation()
  const dispatch = useAppDispatch()

  const takeBack = async () => {
    try {
      await unfinalize({ sid, songId: song.id }).unwrap()
    } catch (error) {
      notify.failed(error, words.stillIn({ song: song.title }), {
        retry: () => void takeBack(),
      })
    }
  }
  const add = async (section: LineupSection) => {
    try {
      await finalize({ sid, songId: song.id, sectionId: section.id }).unwrap()
      notify.undo(
        t.ideas.added({ song: song.title, section: section.name }),
        () => void takeBack()
      )
    } catch (error) {
      if (isAlreadyInLineup(error)) {
        // What was wanted is there. A refused change loads the lineup again, and the song leaves the ideas.
        notify.success(words.alreadyIn({ song: song.title }))
      } else if (isBecause(error, "song/not-here", "section/gone")) {
        notify.error(words.gone)
        // Not through a hook of this row: it may be gone by now, too.
        dispatch(api.util.invalidateTags([{ type: "Songs", id: sid }]))
      } else {
        notify.failed(error, words.failed({ song: song.title }), {
          retry: () => void add(section),
        })
      }
    }
  }

  const only = sections.length === 1 ? sections[0] : undefined
  const button = (
    <Button
      variant="outline"
      size="sm"
      aria-label={words.actionOf({ song: song.title })}
      onClick={only && (() => void add(only))}
    >
      {words.action}
    </Button>
  )
  if (only) return button
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={button} />
      <DropdownMenuContent
        align="end"
        className="w-auto max-w-[min(18rem,var(--available-width))]"
      >
        {sections.length > 0 ? (
          <DropdownMenuGroup>
            <DropdownMenuLabel className="px-2.5">
              {words.whichSection}
            </DropdownMenuLabel>
            {sections.map((section) => (
              <DropdownMenuItem
                key={section.id}
                className={ITEM}
                onClick={() => void add(section)}
              >
                <span className="truncate">{section.name}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        ) : (
          <DropdownMenuItem
            className={ITEM}
            render={<Link to={`/app/shows/${sid}/lineup`} />}
          >
            {words.noSection}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
