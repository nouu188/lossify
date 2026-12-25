import type {
  MemberDto,
  PersonRefDto,
  SpaceMemberDto,
  WriterDto,
} from "@/contracts/api"
import { byName, sameName } from "@/contracts/logic"
import type { Texts } from "@/texts"

/**
 * `sure`: family names that hardly anybody has as a given name. `maybe`: "Hoàng Minh" and "Minh Hoàng" are both
 * everyday names. Without marks more of them are unclear: "Trinh" is a given name or the family name Trịnh.
 */
const wordList = (list: string) => new Set(list.split(" "))
const WITH_MARKS = {
  sure: wordList(
    "nguyễn trần lê phạm huỳnh phan võ đặng bùi đỗ hồ ngô đinh trịnh trương đoàn lưu phùng tạ quách"
  ),
  maybe: wordList(
    "hoàng vũ dương lý hà mai lâm đào tô cao chu châu thái lương vương tống la tăng kiều triệu"
  ),
}
const WITHOUT_MARKS = {
  sure: wordList(
    "nguyen tran le pham huynh phan vo bui do ho ngo luu ta quach"
  ),
  maybe: wordList(
    "hoang vu duong ly ha mai lam dao to cao chu chau thai luong vuong tong la tang kieu trieu " +
      "dang dinh trinh truong doan phung"
  ),
}

const plain = (word: string) => word.normalize("NFD").replace(/\p{M}/gu, "")

/**
 * What friends call somebody, for a greeting: "Hi An". In Vietnam the given name comes last ("Chu Lê Đức Anh" is
 * Anh), but many accounts carry the name the other way round ("Khoa Nguyễn" is Khoa). Where that cannot be told, the
 * whole name: nobody is ever greeted by their family name.
 */
export function givenName(name: string): string {
  const parts = name.normalize("NFC").trim().split(/\s+/)
  const whole = parts.join(" ")
  const last = parts[parts.length - 1]
  if (parts.length === 1) return whole

  // "Dương TK": initials, and nobody is called by those.
  if (/^\p{Lu}{1,3}$/u.test(last) && !/[AEIOUY]/.test(plain(last))) return whole

  const { sure, maybe } = /[^ -~]/.test(whole) ? WITH_MARKS : WITHOUT_MARKS
  const keys = parts.map((part) => part.toLowerCase())
  const isIn = (names: Set<string>) => (key: string) => names.has(key)
  const [first] = keys
  const beforeLast = keys[keys.length - 2]
  const end = keys[keys.length - 1]

  if (sure.has(end))
    // "Lê Nguyễn", "Khoa Nguyễn Lê" and "Lan Thị Nguyễn" can be read in two ways.
    return keys.slice(0, -1).some(isIn(sure)) ||
      (parts.length > 2 && /^(văn|thị|van|thi)$/.test(beforeLast))
      ? whole
      : parts[parts.length - 2]
  // The usual order. "Hà Hoàng" may be the other one, but nobody writes "Hà Thu Hoàng" for Hà.
  if (sure.has(first) || (maybe.has(first) && parts.length > 2)) return last
  // "Minh Hoàng", or "Khoa Nguyễn Văn" with the middle name at the end.
  return maybe.has(end) || keys.some(isIn(sure)) ? whole : last
}

/**
 * For a place that only has names, where a mistake would be for the wrong person. When somebody else in the club has the
 * same one, what they sing or play stands behind it, or else their email address, for whoever may see it.
 */
export function nameApart(
  { memberId, name }: PersonRefDto,
  members: MemberDto[]
): string {
  const others = members.filter(
    (m) => m.id !== memberId && sameName(m.name, name)
  )
  const person = members.find((m) => m.id === memberId)
  if (!person || others.length === 0) return name
  const partsOf = (m: MemberDto) => m.capabilities.join(", ")
  const parts = partsOf(person)
  const isClear = parts !== "" && others.every((m) => partsOf(m) !== parts)
  const more = isClear ? parts : person.email || parts
  return more ? `${name} (${more})` : name
}

/** Who wrote something, inside a sentence. The server keeps no name of somebody who has left. */
export const writerName = (t: Texts, { memberId, name }: WriterDto): string =>
  memberId === null ? t.shared.formerMember : name

/** The name that belongs to a member id. Whoever left is not in the list anymore. */
export function memberName(
  t: Texts,
  members:
    | readonly { memberId: string; name: string }[]
    | ReadonlyMap<string, { name: string }>,
  id: string
): string {
  const member =
    "get" in members ? members.get(id) : members.find((m) => m.memberId === id)
  return member?.name ?? t.shared.someoneWhoLeft
}

/**
 * For a narrow place: what friends call the people of a show, "An, Ngân". Where two of them share that, the whole names. The
 * reader is marked.
 */
export function shortNames(
  t: Texts,
  members: readonly { memberId: string; name: string }[],
  ids: readonly string[],
  meId: string | null
): string[] {
  return ids.map((id) => {
    const name = memberName(t, members, id)
    const short = givenName(name)
    const isClear =
      members.some((m) => m.memberId === id) &&
      !members.some(
        (m) => m.memberId !== id && sameName(givenName(m.name), short)
      )
    return `${isClear ? short : name}${id === meId ? ` ${t.common.you}` : ""}`
  })
}

/** Whom a member can ask in a show: its admins, without the reader. */
export const adminsBut = (
  meId: string | null,
  people: readonly SpaceMemberDto[]
): string[] =>
  people
    .filter((p) => p.role === "admin" && p.memberId !== meId)
    .map((p) => p.name)

/** The same order as everywhere else and as on the server, whatever language the browser speaks. */
export const compareNames = (a: string, b: string): number =>
  byName({ name: a }, { name: b })
