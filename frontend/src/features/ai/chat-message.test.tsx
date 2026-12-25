import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { afterEach, describe, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import type { AiMessageDto, AiProposalDto } from "@/contracts/ai"
import { ChatMessage } from "@/features/ai/chat-message"
import { json, stubApi } from "@/test/api"

const proposal: AiProposalDto = {
  id: "p1",
  kind: "key",
  spaceId: "s",
  title: "Change the key of Tình Cờ",
  changes: [{ label: "Key", before: "C", after: "D" }],
  warnings: [],
  status: "pending",
  expiresAt: new Date(Date.now() + 600_000).toISOString(),
}
const message: AiMessageDto = {
  id: "m1",
  role: "assistant",
  text: "Here it is.",
  tools: [],
  proposals: [proposal],
  outcome: "complete",
  createdAt: "2026-12-23T00:00:00.000Z",
}
const show = (running: boolean) =>
  render(
    <Provider store={store}>
      <ChatMessage
        message={message}
        running={running}
        writing={false}
        workspaceId="w"
        conversationId="c"
      />
    </Provider>
  )

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("a suggestion in the chat", () => {
  it("waits while a later answer is being written", () => {
    const requests = stubApi(() => json(proposal))
    show(true)
    fireEvent.click(screen.getByRole("button", { name: "Apply change" }))
    fireEvent.click(screen.getByRole("button", { name: "Discard" }))
    expect(requests).toHaveLength(0)
  })

  it("says that it was applied, on the card itself", async () => {
    stubApi(() => json({ ...proposal, status: "applied" }))
    show(false)
    fireEvent.click(screen.getByRole("button", { name: "Apply change" }))
    expect(
      await screen.findByText("You applied this change.")
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Apply change" })).toBeNull()
  })
})
