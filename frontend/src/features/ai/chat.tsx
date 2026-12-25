import { ArrowUp, Square } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { useGetSpaceQuery } from "@/app/api/endpoints/spaces"
import { QueryState } from "@/components/states/query-state"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import type { AiStatusDto } from "@/contracts/ai"
import { AI_LIMITS } from "@/contracts/constants"
import { ChatMessage } from "@/features/ai/chat-message"
import type { Assistant } from "@/features/ai/use-assistant"
import { problemMessage } from "@/lib/problem"
import { useTexts } from "@/texts"

const LOW_ON_MESSAGES = 5

export function Chat({
  workspaceId,
  spaceId,
  status,
  assistant,
}: {
  workspaceId: string
  spaceId: string | undefined
  status: AiStatusDto
  assistant: Assistant
}) {
  const {
    assistant: { questions, chat: t },
  } = useTexts("ai")
  const { query, messages, conversationId, running, refused, send, stop } =
    assistant
  const { data: show } = useGetSpaceQuery(spaceId ?? "", { skip: !spaceId })
  const [text, setText] = useState("")
  const list = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const left = status.messagesLeftToday
  const suggestions = [
    questions.practise,
    show ? questions.missing : questions.rehearsal,
    ...(show?.canManage ? [questions.meet] : []),
  ]

  const submit = async (message: string) => {
    const trimmed = message.trim()
    if (!trimmed || running) return
    setText("")
    if (!(await send(trimmed))) setText((current) => current || trimmed)
  }

  // Follow the answer while the reader is at the bottom; leave them alone when they scrolled up to read.
  const following = useRef(true)
  useEffect(() => {
    if (following.current && list.current)
      list.current.scrollTop = list.current.scrollHeight
  }, [messages])
  useEffect(() => field.current?.focus({ preventScroll: true }), [])

  return (
    <>
      <div
        ref={list}
        role="log"
        aria-label={t.label}
        aria-busy={running}
        tabIndex={0}
        onScroll={(event) => {
          const { scrollHeight, scrollTop, clientHeight } = event.currentTarget
          following.current = scrollHeight - scrollTop - clientHeight < 48
        }}
        className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 -outline-offset-2"
      >
        <p className="rounded-xl bg-muted px-3.5 py-2.5 text-pretty text-muted-foreground">
          {t.notAPerson}
        </p>
        <QueryState
          isLoading={query.isLoading}
          isError={query.isError}
          hasData={query.data !== undefined}
          what={t.yours}
          onRetry={() => void query.refetch()}
        >
          {messages.length === 0 ? (
            <div className="grid justify-items-start gap-2 pt-2">
              <p className="text-base font-semibold">
                {t.start({ show: show?.name })}
              </p>
              {suggestions.map((question) => (
                <Button
                  key={question}
                  variant="outline"
                  className="h-auto min-h-10 py-2 text-left whitespace-normal"
                  onClick={() => void submit(question)}
                >
                  {question}
                </Button>
              ))}
              <p className="mt-1 text-pretty text-muted-foreground">
                {t.canChange}
              </p>
            </div>
          ) : (
            messages.map((message, i) => (
              <ChatMessage
                key={message.id}
                message={message}
                running={running}
                writing={running && i === messages.length - 1}
                workspaceId={workspaceId}
                conversationId={conversationId ?? ""}
              />
            ))
          )}
        </QueryState>
      </div>

      <form
        className="shrink-0 border-t px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        onSubmit={(event) => {
          event.preventDefault()
          void submit(text)
        }}
      >
        {refused && (
          <p
            role="alert"
            className="px-1 pb-2 font-medium text-destructive-text"
          >
            {problemMessage(refused.cause, t.notSent)}
          </p>
        )}
        <div className="flex items-end gap-2">
          <Textarea
            ref={field}
            aria-label={t.field}
            aria-describedby="ai-hint"
            placeholder={t.placeholder}
            rows={1}
            maxLength={AI_LIMITS.messageMax}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              // isComposing: Enter accepts a Vietnamese input-method suggestion.
              if (
                event.key !== "Enter" ||
                event.shiftKey ||
                event.nativeEvent.isComposing
              )
                return
              event.preventDefault()
              void submit(text)
            }}
            className="max-h-36 min-h-11 resize-none"
          />
          {running ? (
            <Button
              type="button"
              size="icon-lg"
              variant="outline"
              className="size-11"
              aria-label={t.stop}
              onClick={stop}
            >
              <Square className="fill-current" aria-hidden="true" />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon-lg"
              className="size-11"
              aria-label={t.send}
              aria-disabled={!text.trim() || left === 0}
            >
              <ArrowUp aria-hidden="true" />
            </Button>
          )}
        </div>
        <p
          id="ai-hint"
          className="px-1 pt-2 text-xs text-pretty text-muted-foreground"
        >
          {t.hint({ left: left <= LOW_ON_MESSAGES ? left : null })}
        </p>
      </form>
    </>
  )
}
