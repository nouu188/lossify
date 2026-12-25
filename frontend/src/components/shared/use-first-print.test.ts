import { renderHook } from "@testing-library/react"
import { expect, it } from "vitest"

import { useFirstPrint } from "@/components/shared/use-first-print"
import type { Cover } from "@/contracts/api"

const print = (cover: Cover) => renderHook(() => useFirstPrint(cover))

it("prints a drawing once, not again on the next page", () => {
  const first = print({ motif: "waves", ink: "lacquer" })
  expect(first.result.current).toBe("plate")
  // Not cut short by whatever else changes on the page.
  first.rerender()
  expect(first.result.current).toBe("plate")
  first.unmount()
  expect(
    print({ motif: "waves", ink: "lacquer" }).result.current
  ).toBeUndefined()
  expect(print({ motif: "waves", ink: "jade" }).result.current).toBe("plate")
})
