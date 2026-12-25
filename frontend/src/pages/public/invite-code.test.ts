import { describe, expect, it } from "vitest"

import { inviteCodeFrom } from "@/pages/public/invite-code"

const CODE = "Zk3_x-9QpLmN0aBcDeFgHi"

describe("inviteCodeFrom", () => {
  it.each([
    `https://lossify.club/join/${CODE}`,
    `  lossify.club/join/${CODE}  `,
    `Join us!\nhttps://lossify.club/join/${CODE}?utm=zalo\nSee you there`,
    `https://lossify.club/join/${CODE}/`,
    CODE,
  ])("finds the code in %j", (text) => {
    expect(inviteCodeFrom(text)).toBe(CODE)
  })

  it.each([
    "",
    "hello",
    "https://lossify.club/app",
    "https://lossify.club/join/",
  ])("finds none in %j", (text) => {
    expect(inviteCodeFrom(text)).toBeNull()
  })
})
