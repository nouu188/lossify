/** Reads the JSON events of a `text/event-stream` answer. Comments (": ping") and other fields are skipped. */
export async function* readEvents<T>(
  body: ReadableStream<Uint8Array>
): AsyncGenerator<T> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let rest = ""
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return
      const lines = (rest + decoder.decode(value, { stream: true })).split("\n")
      rest = lines.pop() ?? ""
      for (const line of lines)
        if (line.startsWith("data: ")) yield JSON.parse(line.slice(6)) as T
    }
  } finally {
    // Also runs when the caller stops listening early: closes the connection.
    void reader.cancel().catch(() => undefined)
  }
}
