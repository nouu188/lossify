import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { forgetServer } from "@/app/api/server-watch"
import type { StartAiRunInput } from "@/contracts/ai"
import { startRun } from "@/features/ai/start-run"
import { stubApi } from "@/test/api"

const ask = () =>
  startRun("w", {} as StartAiRunInput, new AbortController().signal).next()

beforeEach(forgetServer)
afterEach(() => {
  vi.unstubAllGlobals()
  forgetServer()
})

/** Every question about the server itself is answered; the message gets what the test wants. */
const answers = (toMessage: () => Response) =>
  stubApi((request) =>
    request.method === "POST"
      ? toMessage()
      : new Response("{}", { headers: { "x-trace-id": "t" } })
  )
const sent = (requests: Request[]) =>
  requests.filter(({ method }) => method === "POST").length

it.each([
  ["with an error", 503, 503],
  ["with 200", 200, 502],
])(
  "takes the page of a host for no answer, also one %s, and sends once",
  async (_name, status, becomes) => {
    const requests = answers(
      () =>
        new Response("<h1>Starting</h1>", {
          status,
          headers: { "content-type": "text/html" },
        })
    )
    await expect(ask()).rejects.toMatchObject({
      status: becomes,
      problem: null,
      offline: false,
    })
    expect(sent(requests)).toBe(1)
  }
)

it("reads what our server writes", async () => {
  answers(
    () =>
      new Response('event: message\ndata: {"type":"text","text":"Xin"}\n\n', {
        headers: { "content-type": "text/event-stream", "x-trace-id": "t" },
      })
  )
  await expect(ask()).resolves.toMatchObject({ done: false })
})
