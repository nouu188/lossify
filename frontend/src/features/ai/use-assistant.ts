import { useEffect, useRef, useState } from "react"

import { aiApi, useGetAiConversationQuery } from "@/app/api/endpoints/ai"
import { useAppDispatch, useAppStore } from "@/app/hooks"
import type { AiConversationDto, AiRunEvent } from "@/contracts/ai"
import {
  applyEvent,
  PENDING_ID,
  withoutQuestion,
  withQuestion,
} from "@/features/ai/chat-state"
import { startRun } from "@/features/ai/start-run"

/** One chat with Lossify AI. It lives in the query cache, so what the server stored and what is being written are one list. */
export function useAssistant(wid: string, spaceId: string | undefined) {
  const dispatch = useAppDispatch()
  const store = useAppStore()
  const query = useGetAiConversationQuery(wid)
  const [running, setRunning] = useState(false)
  /** The last message was not taken, and why. */
  const [refused, setRefused] = useState<{ cause: unknown } | null>(null)
  const abort = useRef<AbortController | null>(null)
  // Leaving the page ends the answer; the server then stops the AI as well.
  useEffect(() => () => abort.current?.abort(), [])

  const current = () =>
    aiApi.endpoints.getAiConversation.select(wid)(store.getState()).data ?? null
  // Only used once the stored chat has loaded: updateQueryData changes entries that exist.
  const show = (chat: AiConversationDto | null) =>
    dispatch(aiApi.util.updateQueryData("getAiConversation", wid, () => chat))
  const update = (
    change: (chat: AiConversationDto) => AiConversationDto | null
  ) => {
    const chat = current()
    if (chat) show(change(chat))
  }

  /** True when the server took the message; otherwise the caller keeps the text. */
  const send = async (text: string): Promise<boolean> => {
    if (running) return false
    const controller = new AbortController()
    abort.current = controller
    const before = current()
    setRunning(true)
    setRefused(null)
    show(withQuestion(before, text, new Date().toISOString()))

    let accepted = false
    let finished = false
    // Words arrive faster than the screen draws: collect them and draw once per frame.
    let waiting: AiRunEvent[] = []
    let frame = 0
    const flush = () => {
      cancelAnimationFrame(frame)
      frame = 0
      const events = waiting
      waiting = []
      if (events.length > 0) update((chat) => events.reduce(applyEvent, chat))
    }
    try {
      const conversationId =
        before && before.id !== PENDING_ID ? before.id : undefined
      for await (const event of startRun(
        wid,
        { message: text, conversationId, spaceId },
        controller.signal
      )) {
        accepted = true
        waiting.push(event)
        if (event.type === "done") {
          finished = true
          const left = event.messagesLeftToday
          dispatch(
            aiApi.util.updateQueryData(
              "getAiStatus",
              wid,
              (status) => void (status.messagesLeftToday = left)
            )
          )
        }
        frame ||= requestAnimationFrame(flush)
      }
    } catch (cause) {
      if (!accepted) {
        update(withoutQuestion)
        if (!controller.signal.aborted) {
          setRefused({ cause })
          // The club or the person may have switched it off meanwhile.
          dispatch(aiApi.util.invalidateTags(["Ai"]))
        }
      }
    } finally {
      flush()
      if (accepted && !finished) {
        update((chat) =>
          applyEvent(chat, {
            type: "done",
            outcome: controller.signal.aborted ? "stopped" : "failed",
            messagesLeftToday: 0,
          })
        )
      }
      abort.current = null
      setRunning(false)
    }
    return accepted
  }

  return {
    query,
    messages: query.data?.messages ?? [],
    conversationId: query.data?.id,
    running,
    refused,
    send,
    stop: () => abort.current?.abort(),
    startNew: () => {
      setRefused(null)
      show(null)
    },
  }
}

export type Assistant = ReturnType<typeof useAssistant>
