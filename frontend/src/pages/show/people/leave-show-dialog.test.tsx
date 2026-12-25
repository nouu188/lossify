import { cleanup, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { LeaveShowDialog } from "@/pages/show/people/leave-show-dialog"
import { aPerson, openShow } from "@/pages/show/people/show-api.fixture"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("leaving a show", () => {
  it.each([
    [0, null],
    [1, "The backstage picture you took stays. Delete it before you go"],
    [3, "The backstage pictures you took stay. Before you go, delete any"],
  ])("says what stays of %i backstage pictures", async (pictures, says) => {
    openShow(
      { people: [aPerson("An")], pictures },
      <LeaveShowDialog
        open
        onOpenChange={() => {}}
        spaceId="s1"
        showName="Tình Ca"
        memberId="an"
      />
    )
    await screen.findByText(/^You have no songs or upcoming rehearsals\./)
    const dialog = screen.getByRole("dialog")
    if (says) expect(dialog).toHaveTextContent(says)
    else expect(dialog).not.toHaveTextContent(/picture/)
  })
})
