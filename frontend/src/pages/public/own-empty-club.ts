import { useGetMeQuery } from "@/app/api/endpoints/auth"
import { useListSpacesQuery } from "@/app/api/endpoints/spaces"
import { useListMembersQuery } from "@/app/api/endpoints/workspace"
import type { MembershipDto } from "@/contracts/api"
import { wayOut } from "@/lib/way-out"

/** The club that somebody started before they got the link of their real one: nobody else is in it, and no show. */
export function useOwnEmptyClub(): MembershipDto | null {
  const memberships = useGetMeQuery().data?.memberships ?? []
  const [only] = memberships
  const mine = memberships.length === 1 && only.role === "admin" ? only : null
  const wid = mine?.workspaceId ?? ""
  const { data: people } = useListMembersQuery(wid, { skip: !mine })
  const { data: shows } = useListSpacesQuery(wid, { skip: !mine })
  return mine &&
    people &&
    wayOut(people, mine.memberId) === "last-person" &&
    shows?.length === 0
    ? mine
    : null
}
