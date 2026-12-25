import type { ComponentProps } from "react"
import { Link } from "react-router-dom"

import { CopyButton } from "@/components/shared/copy-button"
import { Button } from "@/components/ui/button"
import type { Need, NeedAction } from "@/lib/needs"
import { cn } from "@/lib/utils"
import { FillFreeTimeButton } from "@/pages/availability/fill-free-time-button"
import { ReplyNow } from "@/pages/club/overview/reply-now"
import { useTexts } from "@/texts"

type Look = Pick<
  ComponentProps<typeof Button>,
  "variant" | "size" | "className" | "aria-describedby"
>

/** All there is to do about something open. The reader's own answer comes before the reminder for the others. */
export function NeedActions({ need, ...look }: { need: Need } & Look) {
  return (
    <>
      {need.reply && (
        <ReplyNow
          key={need.reply.id}
          rehearsal={need.reply}
          onInk={look.variant === "ink"}
        />
      )}
      {/* Without anybody else to remind, the action would only lead to the same three buttons. */}
      {(!need.reply || "copy" in need.action) && (
        <NeedButton action={need.action} {...look} />
      )}
      {need.fill && (
        <FillFreeTimeButton
          people={need.fill}
          {...look}
          variant={look.variant === "ink" ? "ink-outline" : "ghost"}
        />
      )}
    </>
  )
}

/** The one thing to do about it: go there, or take a reminder along. */
export function NeedButton({
  action,
  className,
  ...props
}: Look & { action: NeedAction }) {
  const t = useTexts()
  const classes = cn(
    // Wraps when the text is large.
    "h-auto min-h-8 max-w-full shrink py-1 whitespace-normal pointer-coarse:min-h-11",
    props.size === "default" && "min-h-10",
    className
  )
  if ("copy" in action)
    return (
      <CopyButton
        text={action.copy}
        what={t.shared.send.reminder}
        className={classes}
        {...props}
      />
    )
  return (
    <Button
      nativeButton={false}
      render={<Link to={action.to} />}
      className={classes}
      {...props}
    >
      {action.label}
    </Button>
  )
}
