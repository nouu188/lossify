import { expect, it } from "vitest"

import { adminsToAsk, workingLink } from "@/lib/invites"

const admin = (name: string, status: "active" | "invited" = "active") => ({
  id: name,
  name,
  role: "admin" as const,
  status,
})

it("names two other club admins, and nobody who never signed in", () => {
  const people = [
    admin("invited", "invited"),
    admin("Me"),
    { ...admin("Linh"), role: "member" as const },
    admin("An"),
    admin("Bình"),
    admin("Chi"),
  ]
  expect(adminsToAsk(people, "Me")).toEqual(["An", "Bình"])
  expect(adminsToAsk([admin("Me")], "Me")).toEqual([])
})

it("knows a link that ran out from one that works", () => {
  const link = { code: "x", expiresAt: "2026-12-30T00:00:00.000Z" }
  expect(workingLink({ ...link, expired: false })?.code).toBe("x")
  expect(workingLink({ ...link, expired: true })).toBeNull()
  expect(workingLink(null)).toBeNull()
})
