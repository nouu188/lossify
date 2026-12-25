import { describe, expect, it } from "vitest"

import type { AiConversationDto, AiRunEvent } from "@/contracts/ai"
import {
  applyEvent,
  withoutQuestion,
  withQuestion,
} from "@/features/ai/chat-state"

const NOW = "2026-12-23T03:00:00.000Z"
const run = (chat: AiConversationDto, ...events: AiRunEvent[]) =>
  events.reduce(applyEvent, chat)
const started = (conversationId: string): AiRunEvent => ({
  type: "started",
  conversationId,
  messageId: "m2",
})

describe("a running answer", () => {
  it("is written into the last message", () => {
    const chat = run(
      withQuestion(null, "What should I practise?", NOW),
      started("c1"),
      {
        type: "tool",
        tool: { id: "t1", name: "get_my_schedule", state: "running" },
      },
      {
        type: "tool",
        tool: { id: "t1", name: "get_my_schedule", state: "done" },
      },
      { type: "text", delta: "Nàng " },
      { type: "text", delta: "Thơ" },
      { type: "done", outcome: "complete", messagesLeftToday: 39 }
    )
    expect(chat.id).toBe("c1")
    expect(chat.messages.map((m) => m.text)).toEqual([
      "What should I practise?",
      "Nàng Thơ",
    ])
    expect(chat.messages[1]).toMatchObject({
      id: "m2",
      outcome: "complete",
      tools: [{ id: "t1", state: "done" }],
    })
  })

  it("drops the earlier messages when the server had to open a new chat", () => {
    const old = run(withQuestion(null, "One", NOW), started("c1"))
    const next = withQuestion(old, "Two", NOW)
    expect(run(next, started("c1")).messages).toHaveLength(4)
    expect(run(next, started("c2")).messages.map((m) => m.text)).toEqual([
      "Two",
      "",
    ])
  })
})

describe("an answer the AI refuses halfway", () => {
  it("does not leave half a sentence", () => {
    const chat = run(
      withQuestion(null, "One", NOW),
      started("c1"),
      { type: "text", delta: "Well, " },
      { type: "done", outcome: "refused", messagesLeftToday: 9 }
    )
    expect(chat.messages[1]).toMatchObject({ text: "", outcome: "refused" })
  })
})

describe("a message the server does not take", () => {
  it("leaves the chat as it was", () => {
    expect(withoutQuestion(withQuestion(null, "One", NOW))).toBeNull()
    const old = run(withQuestion(null, "One", NOW), started("c1"))
    expect(withoutQuestion(withQuestion(old, "Two", NOW))).toEqual(old)
  })
})
