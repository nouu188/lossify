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
  if (!window.__early || !(input instanceof Request) || input.method !== "GET")
    return undefined
  const { pathname, search } = new URL(input.url)
  const response = window.__early[pathname + search]
  delete window.__early[pathname + search]
  return performance.now() < VALID_MS ? response : undefined
}

/** After a sign-in or a log-out: what was asked for before belongs to another session, or to none. */
export function dropEarlyResponses() {
  delete window.__early
}
