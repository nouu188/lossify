import { useEffect, useRef } from "react"
import { Link } from "react-router-dom"

import { CopyButton } from "@/components/shared/copy-button"
import { Button } from "@/components/ui/button"
import { WarningsList } from "@/pages/show/rehearsals/warnings-list"
import { useTexts } from "@/texts"
import type { Send } from "@/texts/values"

/** After saving: Lossify messages nobody, so the text for the group chat is the next thing to do. */
export function SavedPanel({
  heading,
  text,
  send,
  warnings,
  backTo,
  onAnother,
}: {
  heading: string
  /** What to do with the message. */
  text?: string
  /** The message and the button that takes it along. null: the rehearsal is over, so nobody has to be told. */
  send: { message: string; what: Send } | null
  warnings: string[]
  backTo: string
  /** Opens the form again for one like it. Only after planning a new one. */
  onAnother?: () => void
}) {
  const { planner } = useTexts("show")
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    window.scrollTo({ top: 0 })
    title.current?.focus({ preventScroll: true })
  }, [])

  return (
    <div className="grid max-w-xl grid-cols-[minmax(0,1fr)] gap-5">
      <title>{`${heading} · Lossify`}</title>
      <div>
        <h1
          ref={title}
          tabIndex={-1}
          className="font-poster text-title outline-none"
        >
          {heading}
        </h1>
        {send && (
          <p className="mt-1 text-pretty text-muted-foreground">
            {text ?? planner.saved.text}
          </p>
        )}
      </div>
      <WarningsList items={warnings} />
      <div className="flex flex-wrap gap-2">
        {send && (
          <CopyButton
            text={send.message}
            what={send.what}
            variant="default"
            size="default"
          />
        )}
        {onAnother && (
          <Button type="button" variant="outline" onClick={onAnother}>
            {planner.saved.another}
          </Button>
        )}
        <Button
          variant={onAnother ? "ghost" : "outline"}
          nativeButton={false}
          render={<Link to={backTo} />}
        >
          {planner.backToRehearsals}
        </Button>
      </div>
      {send && (
        <p className="rounded-xl bg-muted p-4 wrap-anywhere whitespace-pre-line">
          {send.message}
        </p>
      )}
    </div>
  )
}
