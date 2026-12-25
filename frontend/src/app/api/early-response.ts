declare global {
  interface Window {
    /** Answers index.html asked for while the code was still loading, by address (build/first-screen.ts). */
    __early?: Record<string, Promise<Response>>
  }
}

/** After this the page may have changed things, so a stored answer could be out of date. */
const VALID_MS = 10_000

/** The answer to this request if index.html already asked for it. Each one is used once. */
export function takeEarlyResponse(
  input: RequestInfo | URL
): Promise<Response> | undefined {
  if (!window.__early || !(input instanceof Request)) return undefined
  if (input.method !== "GET") {
    // What was asked for before a change may not know of it.
    dropEarlyResponses()
    return undefined
  }
  const { pathname, search } = new URL(input.url)
  const response = window.__early[pathname + search]
  delete window.__early[pathname + search]
  if (!response || performance.now() >= VALID_MS) return undefined
  const { signal } = input
  // It was asked without knowing how long somebody would wait for it.
  return Promise.race([
    response,
    new Promise<never>((_, reject) => {
      const give = () => reject(signal.reason as Error)
      if (signal.aborted) give()
      else signal.addEventListener("abort", give)
    }),
  ])
}

/** After a sign-in or a log-out: what was asked for before belongs to another session, or to none. */
export function dropEarlyResponses() {
  delete window.__early
}
