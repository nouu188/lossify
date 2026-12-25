import { expect, it } from "vitest"

import { firstSteps } from "@/pages/club/overview/first-steps"
import { en } from "@/test/setup-texts"

const t = { ...en.core, ...en.club }
const club = { scope: "club", joined: 1, invited: 0 } as const
const show = { id: "s1", name: "Tình Ca", lineupCount: 0 }
const done = (steps: ReturnType<typeof firstSteps>) =>
  steps?.map((step) => step.done)

it("starts with inviting people, a show, and songs that wait for the show", () => {
  const steps = firstSteps(t, club, [])
  expect(done(steps)).toEqual([false, false, false])
  expect(steps?.map((step) => step.action?.to)).toEqual([
    "/app/club/people#invite",
    "/app/shows?new=1",
    undefined,
  ])
})

it("ticks off what is there, in any order", () => {
  expect(done(firstSteps(t, club, [show]))).toEqual([false, true, false])
  expect(done(firstSteps(t, { ...club, invited: 1 }, []))).toEqual([
    true,
    false,
    false,
  ])
})

it("leads to the show that waits for songs", () => {
  expect(firstSteps(t, club, [show])?.[2].action?.to).toBe(
    "/app/shows/s1/lineup"
  )
})

it("is gone once all three are done, also when that show is over", () => {
  expect(
    firstSteps(t, { ...club, joined: 2 }, [show, { ...show, lineupCount: 4 }])
  ).toBeNull()
})

it("is only for club admins, who can take these steps", () => {
  expect(firstSteps(t, { ...club, scope: "shows" }, [])).toBeNull()
})
