import type { MemberDto } from "@/contracts/api"

export type WayOut =
  /** Others go on without them. */
  | "leave"
  /** Nobody else could look after the club. */
  | "only-admin"
  /** Nobody else ever signed in. */
  | "last-person"

/** How somebody can get out of their club. The server has the last word. */
export function wayOut(members: MemberDto[], memberId: string): WayOut {
  const others = members.filter(
    (m) => m.id !== memberId && m.status === "active"
  )
  if (others.length === 0) return "last-person"
  return others.some((m) => m.role === "admin") ? "leave" : "only-admin"
}
