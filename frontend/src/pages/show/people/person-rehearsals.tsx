import { Check, Circle, Clock, X, type LucideIcon } from "lucide-react"
import { Link } from "react-router-dom"

import { useSession } from "@/app/session/use-session"
import { QueryState } from "@/components/states/query-state"
import { Skeleton } from "@/components/ui/skeleton"
import type { RehearsalReply } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { cn } from "@/lib/utils"
import { answerDetail } from "@/pages/show/rehearsals/answers"
import { PersonSection } from "@/pages/show/people/person-section"
import type { PersonRehearsal } from "@/pages/show/people/person-summary"
import { useTexts } from "@/texts"

const SIGNS: Record<
  RehearsalReply | "none",
  { icon: LucideIcon; className: string }
> = {
  yes: { icon: Check, className: "text-success-text" },
  late: { icon: Clock, className: "text-warning-text" },
  no: { icon: X, className: "text-destructive-text" },
  none: { icon: Circle, className: "text-muted-foreground" },
}

/** The rehearsals ahead that this person is called to, with their answer in words. Each leads to all its answers. */
export function PersonRehearsals({
  spaceId,
  rehearsals,
  isError,
  onRetry,
}: {
  spaceId: string
  /** Null while loading. */
  rehearsals: PersonRehearsal[] | null
  isError: boolean
  onRetry: () => void
}) {
  const t = useTexts("show")
  const words = t.people.rehearsals
  const format = useFormat()
  const { memberId: meId } = useSession()
  return (
    <PersonSection title={t.common.pages.rehearsals}>
      <QueryState
        isLoading={rehearsals === null}
        isError={isError}
        hasData={rehearsals !== null}
        what={words.what}
        onRetry={onRetry}
        skeleton={<Skeleton className="h-11" />}
      >
        {rehearsals?.length === 0 ? (
          <p className="text-muted-foreground">{words.none}</p>
        ) : (
          <ul>
            {rehearsals?.map(({ rehearsal: r, answer }) => {
              const { icon: Icon, className } = SIGNS[answer?.reply ?? "none"]
              return (
                <li key={r.id}>
                  <Link
                    to={`/app/shows/${spaceId}/rehearsals?answers=${r.id}`}
                    className="-mx-2 grid min-h-11 content-center rounded-lg px-2 py-1.5 transition-colors duration-(--duration-fast) hover:bg-muted"
                  >
                    <span className="flex flex-wrap items-center justify-between gap-x-4">
                      <span>
                        {format.dayShort(r.startsAt)},{" "}
                        <span className="text-muted-foreground">
                          {format.timeRange(r.startsAt, r.endsAt)}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "flex items-center gap-1.5",
                          !answer && "font-semibold"
                        )}
                      >
                        <Icon
                          className={cn("size-4 shrink-0", className)}
                          aria-hidden="true"
                        />
                        {answer
                          ? t.shared.answers[answer.reply]
                          : words.noAnswer}
                      </span>
                    </span>
                    {(answer?.note || answer?.setBy) && (
                      <span className="text-sm text-pretty break-words text-muted-foreground">
                        {answerDetail(t, answer, meId)}
                      </span>
                    )}
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </QueryState>
    </PersonSection>
  )
}
