import { useEffect, useId, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import type { GearAnswer as Answer, WriterDto } from "@/contracts/api"
import { GEAR_ANSWERS } from "@/contracts/constants"
import { GEAR_ANSWER_ICONS } from "@/lib/gear"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/**
 * "Can you bring it?" One tap answers. Then it says what they said, with the way to change it. An answer that a show admin
 * wrote down says so until the person gives their own, which may be the same one.
 */
export function GearAnswer({
  thing,
  mine,
  isTaking = false,
  onAnswer,
  className,
}: {
  thing: string
  /** null: not answered yet. */
  mine: { answer: Answer; setBy: WriterDto | null } | null
  /** Nobody has asked the reader: they can only say yes. */
  isTaking?: boolean
  onAnswer: (answer: Answer) => void
  className?: string
}) {
  const t = useTexts()
  const words = t.shared.gear
  const saidId = useId()
  /** null until somebody touches it, so nothing takes the focus on arrival. */
  const [step, setStep] = useState<"choosing" | "done" | null>(null)
  const changeButton = useRef<HTMLButtonElement>(null)
  const question = useRef<HTMLDivElement>(null)
  const isAsking = !mine || step === "choosing"
  useEffect(() => {
    if (step !== "done") return
    // The button they used is gone now.
    if (!isAsking) changeButton.current?.focus({ preventScroll: true })
    // It was not saved after all, so the question is back.
    else if (document.activeElement === document.body)
      question.current?.querySelector("button")?.focus({ preventScroll: true })
  }, [step, isAsking])

  if (isAsking)
    return (
      <div
        ref={question}
        role="group"
        aria-label={words.question({ thing })}
        className={cn("flex flex-wrap gap-2", className)}
      >
        {GEAR_ANSWERS.filter((answer) => answer === "yes" || !isTaking).map(
          (answer) => {
            const Icon = GEAR_ANSWER_ICONS[answer]
            const isMine = mine?.answer === answer
            return (
              <Button
                key={answer}
                variant={isMine ? "default" : "outline"}
                size="sm"
                autoFocus={isMine}
                aria-pressed={isTaking ? undefined : isMine}
                onClick={() => {
                  setStep("done")
                  // The same answer again is only news when somebody else wrote it down.
                  if (!isMine || mine?.setBy) onAnswer(answer)
                }}
              >
                {isMine && <Icon aria-hidden="true" />}
                {words.answers[answer]}
              </Button>
            )
          }
        )}
      </div>
    )

  const Icon = GEAR_ANSWER_ICONS[mine.answer]
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4", className)}>
      <p id={saidId} className="flex items-center gap-2 font-semibold">
        <Icon className="size-5 shrink-0" aria-hidden="true" />
        {mine.setBy
          ? words.writtenBy[mine.answer]({
              name: mine.setBy.memberId && mine.setBy.name,
            })
          : words.said[mine.answer]}
      </p>
      <Button
        ref={changeButton}
        variant="ghost"
        size="sm"
        aria-describedby={saidId}
        onClick={() => setStep("choosing")}
        className="-ml-2 px-2"
      >
        {t.common.change}
      </Button>
    </div>
  )
}
