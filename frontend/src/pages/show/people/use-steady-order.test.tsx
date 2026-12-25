import { renderHook } from "@testing-library/react"
import { expect, it } from "vitest"

import type { SpaceMemberDto } from "@/contracts/api"
import { useSteadyOrder } from "@/pages/show/people/use-steady-order"

const people = (...ids: string[]) =>
  ids.map((memberId) => ({ memberId }) as SpaceMemberDto)

it("does not sort again while songs are given out, only when somebody comes", () => {
  type Props = {
    ids: string[]
    order: "name" | "songs"
    songs: Record<string, number> | null
  }
  const { result, rerender } = renderHook(
    ({ ids, order, songs }: Props) =>
      useSteadyOrder(
        people(...ids),
        order,
        songs && ((id) => songs[id] ?? 0)
      ).map((p) => p.memberId),
    { initialProps: { ids: ["an", "bo", "cu"], order: "songs", songs: null } }
  )
  expect(result.current).toEqual(["an", "bo", "cu"])
  rerender({ ids: ["an", "bo", "cu"], order: "songs", songs: { cu: 2, bo: 1 } })
  expect(result.current).toEqual(["cu", "bo", "an"])
  rerender({ ids: ["an", "bo", "cu"], order: "songs", songs: { an: 9, cu: 2 } })
  expect(result.current).toEqual(["cu", "bo", "an"])
  rerender({
    ids: ["an", "bo", "cu", "du"],
    order: "songs",
    songs: { an: 9, cu: 2 },
  })
  expect(result.current).toEqual(["an", "cu", "bo", "du"])
  rerender({ ids: ["an", "bo", "cu", "du"], order: "name", songs: { du: 1 } })
  expect(result.current).toEqual(["an", "bo", "cu", "du"])
})
