import { TAB_ID } from "@/app/api/base-api"
import type { AiRunEvent, StartAiRunInput } from "@/contracts/ai"
import { CLIENT_ID_HEADER } from "@/contracts/constants"
import { readEvents } from "@/features/ai/event-stream"
import { isProblemDto, type ApiError } from "@/lib/problem"
import { languageNow } from "@/texts"

/**
 * Sends a message and yields the answer as it is written. Throws an ApiError when the server refuses the message
 * (nothing was sent to the AI then) or cannot be reached.
 */
export async function* startRun(
  wid: string,
  input: StartAiRunInput,
  signal: AbortSignal
): AsyncGenerator<AiRunEvent> {
  let response: Response
  try {
    response = await fetch(`/api/workspaces/${wid}/ai/runs`, {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        [CLIENT_ID_HEADER]: TAB_ID,
      },
      body: JSON.stringify({ ...input, language: languageNow() }),
      signal,
    })
  } catch (error) {
    if (signal.aborted) throw error
    throw {
      status: "FETCH_ERROR",
      problem: null,
      offline: true,
    } satisfies ApiError
  }
  if (!response.ok || !response.body) {
    const body: unknown = await response.json().catch(() => null)
    throw {
      status: response.status,
      problem: isProblemDto(body) ? body : null,
      offline: false,
    } satisfies ApiError
  }
  yield* readEvents<AiRunEvent>(response.body)
}
