import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, expect, it } from "vitest"

import { WarningsList } from "@/pages/show/rehearsals/warnings-list"

afterEach(cleanup)

it("says the same thing once, however many rehearsals are in the way", () => {
  render(
    <WarningsList items={["The place is taken", "Too late", "Too late"]} />
  )
  expect(
    screen.getAllByRole("listitem").map((item) => item.textContent)
  ).toEqual(["The place is taken", "Too late"])
})
