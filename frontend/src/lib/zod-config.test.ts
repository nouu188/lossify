import { expect, it } from "vitest"

import "@/lib/zod-config"

it("is where zod looks for its settings", async () => {
  const { config } = await import("zod/v4/core")
  expect(config().jitless).toBe(true)
})
