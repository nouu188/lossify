import { describe, expect, it } from "vitest"

import { readEvents } from "@/features/ai/event-stream"

const encoder = new TextEncoder()
function streamOf(...chunks: (string | Uint8Array)[]) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks)
        controller.enqueue(
          typeof chunk === "string" ? encoder.encode(chunk) : chunk
        )
      controller.close()
    },
  })
}
async function collect(stream: ReadableStream<Uint8Array>) {
  const events: unknown[] = []
  for await (const event of readEvents(stream)) events.push(event)
  return events
}

describe("readEvents", () => {
  it("reads events, however the network cuts them", async () => {
    expect(
      await collect(streamOf('data: {"a":1}\n\nda', 'ta: {"a"', ":2}\n\n"))
    ).toEqual([{ a: 1 }, { a: 2 }])
  })

  it("keeps letters whole when a chunk ends inside one", async () => {
    const bytes = encoder.encode('data: "Nàng Thơ"\n\n')
    const cut = bytes.indexOf(0xc3) + 1
    expect(
      await collect(streamOf(bytes.slice(0, cut), bytes.slice(cut)))
    ).toEqual(["Nàng Thơ"])
  })

  it("skips pings", async () => {
    expect(await collect(streamOf(': ping\n\ndata: "x"\n\n'))).toEqual(["x"])
  })
})
