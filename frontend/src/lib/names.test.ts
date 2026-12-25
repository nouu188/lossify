import { describe, expect, it } from "vitest"

import type { MemberDto, SpaceMemberDto } from "@/contracts/api"
import {
  adminsBut,
  compareNames,
  givenName,
  memberName,
  nameApart,
  shortNames,
} from "@/lib/names"
import { vi } from "@/test/languages"
import { en } from "@/test/setup-texts"

describe("givenName", () => {
  it("takes the last token, because Vietnamese given names come last", () => {
    expect(givenName("Minh An")).toBe("An")
    expect(givenName("Chu Lê Đức Anh")).toBe("Anh")
    expect(givenName("Bùi Minh Phúc")).toBe("Phúc")
    expect(givenName("Hoàng Lan Anh")).toBe("Anh")
    expect(givenName("Nguyen Van An")).toBe("An")
  })

  it("finds it in front of a family name, as many accounts write it", () => {
    expect(givenName("Tam Lê")).toBe("Tam")
    expect(givenName("Khoa Nguyễn")).toBe("Khoa")
    expect(givenName("Mỹ Ngọc Trần")).toBe("Ngọc")
    expect(givenName("Khoa Nguyen")).toBe("Khoa")
  })

  it("says the whole name where nobody can tell", () => {
    for (const name of [
      "Minh Hoàng",
      "Thắng Vũ",
      "Lê Nguyễn",
      "Lan Thị Nguyễn",
      "Khoa Nguyễn Văn",
      "Bao Tran Le",
      "Mai Trinh",
      // Initials at the end.
      "Dương TK",
      "Minh An NĐ",
    ])
      expect(givenName(name), name).toBe(name)
  })

  it("returns the only token for a one-word name", () => {
    expect(givenName("Minh")).toBe("Minh")
  })

  it("ignores surrounding and repeated whitespace", () => {
    expect(givenName("  Chu   Lê  Đức   Anh  ")).toBe("Anh")
  })

  it("returns an empty string for a blank name", () => {
    expect(givenName("   ")).toBe("")
  })
})

it("sorts names the Vietnamese way in every browser: Đ comes after D", () => {
  expect(
    ["Đức Duy", "Thắng Vũ", "Dương TK", "Thảo Vy"].sort(compareNames)
  ).toEqual(["Dương TK", "Đức Duy", "Thảo Vy", "Thắng Vũ"])
})

it("finds a name in a list or a map, and has one word for whoever left", () => {
  const an = { memberId: "1", name: "Minh An" }
  expect(memberName(en.core, [an], "1")).toBe("Minh An")
  expect(memberName(en.core, new Map([["1", an]]), "1")).toBe("Minh An")
  expect(memberName(en.core, [an], "2")).toBe("Former member")
  expect(memberName(vi.core, [an], "2")).toBe("Thành viên cũ")
})

describe("nameApart", () => {
  const member = (id: string, capabilities: string[], email: string | null) =>
    ({ id, name: "Minh An", capabilities, email }) as MemberDto
  const apart = (...members: MemberDto[]) =>
    nameApart({ memberId: "a", name: "Minh An" }, members)

  it("leaves a name alone that is there once", () => {
    expect(apart(member("a", ["Bass"], "a@x.dev"))).toBe("Minh An")
    expect(apart()).toBe("Minh An")
  })

  it("says what they play, or their email address when that tells nothing", () => {
    const an = member("a", ["Vocals", "Bass"], "a@x.dev")
    expect(apart(an, member("b", ["Bass"], "b@x.dev"))).toBe(
      "Minh An (Vocals, Bass)"
    )
    expect(apart(an, member("b", ["Vocals", "Bass"], "b@x.dev"))).toBe(
      "Minh An (a@x.dev)"
    )
    expect(
      apart(member("a", [], "a@x.dev"), member("b", ["Bass"], "b@x.dev"))
    ).toBe("Minh An (a@x.dev)")
  })

  it("says what is left where the reader sees no email addresses", () => {
    const an = member("a", ["Bass"], null)
    expect(apart(an, { ...an, id: "b" })).toBe("Minh An (Bass)")
    expect(apart(member("a", [], null), member("b", ["Bass"], null))).toBe(
      "Minh An"
    )
  })
})

it("names the admins of a show whom the reader can ask", () => {
  const person = (name: string, role: "admin" | "member") =>
    ({ memberId: name, name, role }) as SpaceMemberDto
  const people = [
    person("Tam Lê", "admin"),
    person("Minh An", "member"),
    person("Chu Lê Đức Anh", "admin"),
  ]
  expect(adminsBut("Minh An", people)).toEqual(["Tam Lê", "Chu Lê Đức Anh"])
  expect(adminsBut("Tam Lê", people)).toEqual(["Chu Lê Đức Anh"])
  expect(adminsBut(null, [])).toEqual([])
})

describe("shortNames", () => {
  const people = [
    { memberId: "1", name: "Lê Minh An" },
    { memberId: "2", name: "Trần Kim Ngân" },
    { memberId: "3", name: "Phạm Thảo Ngân" },
  ]
  it("are what friends say, and whole where two people share that", () => {
    expect(shortNames(vi.core, people, ["1", "2"], "1")).toEqual([
      "An (bạn)",
      "Trần Kim Ngân",
    ])
  })

  it("say so for somebody who is not in the show any more", () => {
    expect(shortNames(en.core, people, ["9"], null)).toEqual([
      en.core.shared.someoneWhoLeft,
    ])
  })
})
