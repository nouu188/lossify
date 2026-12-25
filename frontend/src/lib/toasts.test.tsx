import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, expect, it } from "vitest"

import { Toaster } from "@/components/ui/toast"
import { toast } from "@/lib/toasts"

afterEach(cleanup)

it("shows what was said before there was anything to show it, as it stands by then", async () => {
  const gone = toast.add({ title: "Saving" })
  const kept = toast.add({ title: "Almost saved" })
  toast.close(gone)
  toast.update(kept, { title: "Saved" })
  render(<Toaster />)
  expect(await screen.findByText("Saved")).toBeInTheDocument()
  expect(screen.queryByText("Almost saved")).toBeNull()
  expect(screen.queryByText("Saving")).toBeNull()

  toast.add({ title: "Copied" })
  expect(await screen.findByText("Copied")).toBeInTheDocument()
})
