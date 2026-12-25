import { render, screen, within } from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { expect, it } from "vitest"

import { store } from "@/app/store"
import type { RehearsalDto, SongDto, SpaceMemberDto } from "@/contracts/api"
import { RunningSongs } from "@/pages/show/rehearsals/running-songs"

const byId = <T,>(key: string, things: object[]) =>
  new Map(things.map((t) => [(t as Record<string, string>)[key], t as T]))

it("says next to each name what they answered, unless they are coming", () => {
  const reply = (memberId: string, answer: string, note = "") => ({
    memberId,
    reply: answer,
    note,
  })
  render(
    <Provider store={store}>
      <MemoryRouter>
        <RunningSongs
          rehearsal={
            {
              id: "r1",
              spaceId: "s1",
              startsAt: "2026-12-25T12:00:00.000Z",
              endsAt: "2026-12-25T14:00:00.000Z",
              songIds: ["song"],
              replies: [
                reply("an", "late"),
                reply("thu", "late", "19:30"),
                reply("tam", "yes"),
                reply("vu", "no", "flu"),
              ],
            } as unknown as RehearsalDto
          }
          now={Date.parse("2026-12-25T12:05:00.000Z")}
          songById={byId<SongDto>("id", [
            {
              id: "song",
              title: "Tình Cờ",
              cover: { ink: "jade", motif: "moon" },
              parts: [
                {
                  id: "p1",
                  name: "Vocals",
                  memberIds: ["an", "thu", "tam", "vu", "ngan"],
                },
                { id: "p2", name: "Bass", memberIds: [] },
              ],
            },
          ])}
          memberById={byId<SpaceMemberDto>("memberId", [
            { memberId: "an", name: "Minh An" },
            { memberId: "thu", name: "Hà Thu" },
            { memberId: "tam", name: "Tam Lê" },
            { memberId: "vu", name: "Thắng Vũ" },
            { memberId: "ngan", name: "Nguyễn Ngân" },
          ])}
        />
      </MemoryRouter>
    </Provider>
  )
  const songs = screen.getByRole("list", { name: "Songs in order" })
  const parts = within(within(songs).getAllByRole("listitem")[0])
    .getAllByRole("listitem")
    .map((part) => part.textContent)
  expect(parts).toEqual([
    "Vocals: Minh An late, Hà Thu late (19:30), Tam Lê, Thắng Vũ can't come, Nguyễn Ngân no answer",
    "Bass: needs someone",
  ])
})
