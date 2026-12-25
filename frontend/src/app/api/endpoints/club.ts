import type {
  ClubHistoryDto,
  ClubOverviewDto,
  ClubStatsDto,
  CreateWorkspaceInput,
  MembershipDto,
  StatsRange,
} from "@/contracts/api"
import type { ClubEventGroup } from "@/contracts/constants"
import { api } from "@/app/api/base-api"
import { clubEntered } from "@/app/api/endpoints/auth"
import { languageNow } from "@/texts"

/** Starting and closing a club, and what only its admins see: overview, charts, history. */
export const clubApi = api.injectEndpoints({
  endpoints: (build) => ({
    startClub: build.mutation<MembershipDto, CreateWorkspaceInput>({
      query: (body) => ({
        url: "workspaces",
        method: "POST",
        // The first parts get their names in it.
        body: { ...body, language: languageNow() },
      }),
      async onQueryStarted(_body, { dispatch, queryFulfilled }) {
        const result = await queryFulfilled.catch(() => null)
        if (result) clubEntered(dispatch, result.data)
      },
      invalidatesTags: ["Me"],
    }),
    deleteClub: build.mutation<void, string>({
      query: (wid) => ({ url: `workspaces/${wid}`, method: "DELETE" }),
      invalidatesTags: ["Me"],
    }),
    /** Like removing a person, but nothing of the club may load again: it has no answers for whoever left. */
    leaveClub: build.mutation<void, { wid: string; memberId: string }>({
      query: ({ wid, memberId }) => ({
        url: `workspaces/${wid}/members/${memberId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Me"],
    }),
    getClubOverview: build.query<ClubOverviewDto, string>({
      query: (wid) => ({ url: `workspaces/${wid}/overview` }),
      providesTags: ["ClubOverview"],
    }),
    getClubStats: build.query<ClubStatsDto, { wid: string; range: StatsRange }>(
      {
        query: ({ wid, range }) => ({
          url: `workspaces/${wid}/stats`,
          params: { range },
        }),
        providesTags: ["ClubStats"],
      }
    ),
    // Asked for page after page. When something changes, all open pages load again, so none overlap or leave a gap.
    getClubHistory: build.infiniteQuery<
      ClubHistoryDto,
      { wid: string; group: ClubEventGroup | null },
      string | null
    >({
      infiniteQueryOptions: {
        initialPageParam: null,
        getNextPageParam: (last) => last.next,
      },
      query: ({ queryArg: { wid, group }, pageParam }) => ({
        url: `workspaces/${wid}/history`,
        params: { group: group ?? undefined, before: pageParam ?? undefined },
      }),
      providesTags: ["ClubHistory"],
    }),
  }),
})

export const {
  useStartClubMutation,
  useDeleteClubMutation,
  useLeaveClubMutation,
  useGetClubOverviewQuery,
  useGetClubStatsQuery,
  useGetClubHistoryInfiniteQuery,
} = clubApi
