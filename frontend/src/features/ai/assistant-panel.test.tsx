import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import type { AiMessageDto, AiStatusDto } from "@/contracts/ai"
import { AssistantPanel } from "@/features/ai/assistant-panel"
import AboutAiPage from "@/pages/ai/about-ai-page"
import { json, stubApi } from "@/test/api"
import { inVietnamese } from "@/test/languages"
import { marked, unmarked } from "@/test/marks"
import { en } from "@/test/setup-texts"
import { putTexts } from "@/texts"

const STATUS = {
  configured: true,
  enabled: true,
  consentedAt: null,
  excluded: false,
  messagesLeftToday: 3,
  model: null,
} as unknown as AiStatusDto

const message = (over: Partial<AiMessageDto>): AiMessageDto => ({
  id: "m",
  role: "assistant",
  text: "42",
  tools: [],
  proposals: [],
  outcome: "complete",
  createdAt: "2026-12-23T00:00:00.000Z",
  ...over,
})

function open({
  status = STATUS,
  messages = [],
  run = () => json({}, 500),
}: {
  status?: AiStatusDto
  messages?: AiMessageDto[]
  /** What the server says to a message. */
  run?: () => Response
} = {}) {
  stubApi((request) => {
    const { pathname } = new URL(request.url)
    if (request.method === "POST") return run()
    if (pathname === "/api/me")
      return json({
        user: { id: "u", name: "Me", email: "me@x.org", avatarUrl: null },
        memberships: [
          { memberId: "me", workspaceId: "w", workspaceName: "CLB" },
        ],
      })
    if (pathname.endsWith("/home"))
      return json({
        shows: [],
        hasUpcomingAvailability: true,
        freeTimeHelp: null,
      })
    if (pathname.endsWith("/ai")) return json(status)
    if (/\/ai\/[^/]+$/.test(pathname))
      return json(messages.length > 0 ? { id: "c", messages } : null)
    return json([])
  })
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <AssistantPanel
          open
          onOpenChange={() => undefined}
          status={status}
          workspaceId="w"
          spaceId={undefined}
        />
      </MemoryRouter>
    </Provider>
  )
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
})
afterEach(() => {
  cleanup()
  act(() => void store.dispatch(api.util.resetApiState()))
  vi.unstubAllGlobals()
})

const CONSENTED = { ...STATUS, consentedAt: "2026-12-01T00:00:00.000Z" }

it("keeps the reason of a refusal, not the sentence, so that it changes with the language", async () => {
  open({
    status: CONSENTED,
    run: () =>
      json(
        {
          status: 429,
          code: "ai/limit",
          title: "Limit",
          detail: "from the server",
          reason: "ai/budget",
        },
        429
      ),
  })
  const field = await screen.findByLabelText("Message to Lossify AI")
  fireEvent.change(field, { target: { value: "Hi" } })
  fireEvent.click(screen.getByRole("button", { name: "Send" }))
  const said = await screen.findByRole("alert")
  expect(said).toHaveTextContent(en.core.problems["ai/budget"])
  inVietnamese()
  expect(said).toHaveTextContent(
    "Lossify AI đã hết lượt dùng trong tháng này. Mọi thứ khác vẫn dùng được."
  )
  // What was typed is still there.
  expect(screen.getByLabelText("Tin nhắn cho Lossify AI")).toHaveValue("Hi")
})

it("leaves no text behind in the code: the ready answers and the question before the AI", async () => {
  act(() => putTexts("en", marked(en)))
  open()
  await screen.findByRole("button", { name: /Turn on Lossify AI/ })
  for (const row of screen.getAllByRole("button", { expanded: false })) {
    fireEvent.click(row)
    expect(unmarked(document.body)).toEqual([])
  }
  fireEvent.click(screen.getByRole("button", { name: /Turn on Lossify AI/ }))
  await screen.findByRole("checkbox")
  // The badge says the same in both languages.
  expect(unmarked(document.body)).toEqual(["AI"])
})

it("leaves no text behind in the code: the chat, a suggestion and a report", async () => {
  act(() => putTexts("en", marked(en)))
  open({
    status: CONSENTED,
    messages: [
      message({ id: "1", role: "user" }),
      message({
        id: "2",
        tools: [
          { id: "t", name: "get_show", state: "done" },
          { id: "u", name: "find_times", state: "done" },
        ] as unknown as AiMessageDto["tools"],
        outcome: "too-long",
        proposals: [
          {
            id: "p",
            kind: "key",
            spaceId: "s",
            title: "1",
            changes: [{ label: "2", before: "", after: "D" }],
            warnings: [],
            status: "pending",
            expiresAt: new Date(Date.now() + 600_000).toISOString(),
          },
        ],
      }),
    ],
  })
  fireEvent.click(
    await screen.findByRole("button", { name: /Report this answer/ })
  )
  await screen.findByRole("radiogroup")
  // "to" is the arrow of the change: it comes from the texts, but an attribute has no marks of its own.
  expect(unmarked(document.body)).toEqual(["AI", "to"])
})

it("leaves no text behind in the code: the page about it", async () => {
  act(() => putTexts("en", marked(en)))
  open()
  cleanup()
  render(
    <Provider store={store}>
      <MemoryRouter>
        <AboutAiPage />
      </MemoryRouter>
    </Provider>
  )
  await screen.findByText(/ask the club admins of/)
  expect(unmarked(document.body)).toEqual([])
})
