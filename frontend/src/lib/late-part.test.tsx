import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { latePart } from "@/lib/late-part"

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const Full = ({ name }: { name: string }) => <p>Hello {name}</p>

it("shows what stands there meanwhile, then the part, and never loads it twice", async () => {
  const load = vi.fn(async () => Full)
  const late = latePart(load)
  render(<late.Part name="Lan" meanwhile="…" />)
  expect(screen.getByText("…")).toBeVisible()

  await act(late.get)
  expect(screen.getByText("Hello Lan")).toBeVisible()
  await late.get()
  expect(load).toHaveBeenCalledTimes(1)
})

it("does not try without a connection, and does later", async () => {
  const load = vi.fn(async () => Full)
  const late = latePart(load)
  const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
  await expect(late.get()).rejects.toThrow()
  expect(load).not.toHaveBeenCalled()

  onLine.mockReturnValue(true)
  await late.get()
  expect(load).toHaveBeenCalled()
})
