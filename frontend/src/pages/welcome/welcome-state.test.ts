import { afterEach, expect, it } from "vitest"

import type { MembershipDto } from "@/contracts/api"
import { markWelcomeSkipped, needsWelcome } from "@/pages/welcome/welcome-state"

const me = (capabilities: string[], filledInBy?: string) =>
  ({
    memberId: "me",
    capabilities,
    partsBy: filledInBy ? { memberId: "x", name: filledInBy } : null,
  }) as MembershipDto

afterEach(() => window.localStorage.clear())

it("welcomes people who have not chosen their parts themselves, once", () => {
  expect(needsWelcome(me([]))).toBe(true)
  expect(needsWelcome(me(["Vocals"]))).toBe(false)
  expect(needsWelcome(me(["Vocals"], "Tam Lê"))).toBe(true)
  markWelcomeSkipped("me")
  expect(needsWelcome(me(["Vocals"], "Tam Lê"))).toBe(false)
})
