import { vi } from "vitest"

/** Answers the app's own requests. Undone by vi.unstubAllGlobals(). */
export function stubApi(
  answer: (request: Request) => Response | Promise<Response>
) {
  const NodeRequest = globalThis.Request
  // Node's Request takes full addresses only; a browser completes "/api/..." with the page's.
  vi.stubGlobal(
    "Request",
    class extends NodeRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(
          typeof input === "string"
            ? new URL(input, window.location.href)
            : input,
          init
        )
      }
    }
  )
  const requests: Request[] = []
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init)
      requests.push(request)
      return answer(request)
    }
  )
  return requests
}

/** As our server answers. What a proxy says for a server that is not there has no id. */
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "x-trace-id": "t" },
  })
