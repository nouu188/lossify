import { ChevronDown } from "lucide-react"
import { useId, type ComponentProps } from "react"

import { PersonStack } from "@/components/shared/person-stack"
import { memberName } from "@/lib/names"
import { AnswerGroups } from "@/pages/show/rehearsals/answer-groups"
import { answerSummary, groupAnswers } from "@/pages/show/rehearsals/answers"
import { useTexts } from "@/texts"

/** For show admins: the answers in one line, with names and notes one tap away. */
export function RehearsalAnswers({
  open,
  onToggle,
  ...groups
}: ComponentProps<typeof AnswerGroups> & {
  open: boolean
  onToggle: (button: Element) => void
}) {
  const t = useTexts()
  const panelId = useId()
  const { rehearsal, memberById, isOver } = groups
  const answers = groupAnswers(rehearsal)
  const faces = [...answers.yes, ...answers.late, ...answers.no].map(
    ({ memberId }) => ({
      memberId,
      name: memberName(t, memberById, memberId),
      avatarUrl: memberById.get(memberId)?.avatarUrl,
    })
  )

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={(event) => onToggle(event.currentTarget)}
        className="group -mx-2 flex min-h-9 items-center gap-2.5 rounded-lg px-2 text-left text-sm font-medium transition-colors duration-(--duration-fast) hover:bg-muted @max-[12rem]:flex-wrap pointer-coarse:min-h-11"
      >
        {faces.length > 0 && (
          <span aria-hidden="true">
            <PersonStack people={faces} />
          </span>
        )}
        <span className="text-balance">
          {answerSummary(t, answers, isOver)}
        </span>
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--duration-base) group-aria-expanded:rotate-180"
        />
      </button>
      <div
        id={panelId}
        hidden={!open}
        // On a phone the names need the room under the day as well, unless the day stands above.
        className="mt-2 rounded-xl bg-muted p-4 max-md:@min-[16rem]/day:-ml-16"
      >
        {open && <AnswerGroups {...groups} />}
      </div>
    </div>
  )
}
