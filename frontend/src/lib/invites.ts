import type { InviteDto, MemberDto } from "@/contracts/api"

/** The invite link, if it still lets people in. */
export const workingLink = (
  invite: InviteDto | null | undefined
): InviteDto | null => (invite && !invite.expired ? invite : null)

/** Who can help with an invite: at most two other club admins. One who never signed in cannot. */
export const adminsToAsk = (
  people: Pick<MemberDto, "id" | "name" | "role" | "status">[],
  myId: string | null
): string[] =>
  people
    .filter(
      ({ id, role, status }) =>
        role === "admin" && status === "active" && id !== myId
    )
    .map(({ name }) => name)
    .slice(0, 2)
