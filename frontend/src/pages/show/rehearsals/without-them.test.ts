import { expect, it } from "vitest"

import type { RehearsalReply, SongDto } from "@/contracts/api"
import { inShort, withoutThem } from "@/pages/show/rehearsals/without-them"
import { en } from "@/test/setup-texts"

const t = { ...en.core, ...en.show }
const reply = (memberId: string, answer: RehearsalReply) => ({
  memberId,
  reply: answer,
  note: "",
  setBy: null,
})
const song = (title: string, parts: Record<string, string[]>) => ({
  title,
  parts: Object.entries(parts).map(([name, memberIds]) => ({
    id: name,
    name,
    memberIds,
  })) as SongDto["parts"],
})
const say = (
  replies: ReturnType<typeof reply>[],
  ...songs: ReturnType<typeof song>[]
) => withoutThem(t, replies, songs, (id) => id)

it("names the part that loses its last person", () => {
  const songs = [
    song("Tình Cờ", { Vocals: ["An", "Thu"], Guitar: ["Vũ"], Bass: [] }),
    song("Quá Lâu", { Vocals: ["Vũ", "Thu"] }),
  ]
  expect(say([reply("Vũ", "no")], ...songs)).toEqual([
    "Without Vũ, there's nobody for Guitar in “Tình Cờ”.",
  ])
})

it("counts nobody out who is late, coming or silent", () => {
  const songs = [
    song("Tình Cờ", { Vocals: ["An"], Guitar: ["Vũ"], Bass: ["Thu"] }),
  ]
  expect(say([reply("An", "late"), reply("Vũ", "yes")], ...songs)).toEqual([])
})

it("says it once for each song", () => {
  const songs = [song("Tình Cờ", { Vocals: ["An", "Vũ"], Guitar: ["Vũ"] })]
  expect(say([reply("An", "no"), reply("Vũ", "no")], ...songs)).toEqual([
    "Without An and Vũ, there's nobody for Vocals or Guitar in “Tình Cờ”.",
  ])
})

it("keeps a long list short", () => {
  expect(inShort(t, ["a", "b"])).toEqual(["a", "b"])
  expect(inShort(t, ["a", "b", "c"])).toEqual([
    "a",
    "b",
    "1 more song won't have enough people.",
  ])
  expect(inShort(t, ["a", "b", "c", "d"]).at(-1)).toBe(
    "2 more songs won't have enough people."
  )
})
