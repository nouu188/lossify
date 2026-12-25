import type { JoinPreviewDto, MembershipDto } from "@/contracts/api"
import { api } from "@/app/api/base-api"
import { authApi, clubEntered } from "@/app/api/endpoints/auth"

export const joinApi = api.injectEndpoints({
  endpoints: (build) => ({
    getJoinPreview: build.query<JoinPreviewDto, string>({
      query: (code) => ({ url: `join/${encodeURIComponent(code)}` }),
      providesTags: ["JoinPreview"],
    }),
    joinWorkspace: build.mutation<MembershipDto, string>({
      query: (code) => ({
        url: `join/${encodeURIComponent(code)}`,
        method: "POST",
      }),
      async onQueryStarted(_code, { dispatch, queryFulfilled }) {
        // Failures are reported by the mutation hook; this only runs on success.
        const result = await queryFulfilled.catch(() => null)
        if (result) clubEntered(dispatch, result.data)
      },
      invalidatesTags: ["Me"],
    }),
    /** Yes to an invitation by email. */
    acceptInvitation: build.mutation<MembershipDto, string>({
      query: (id) => ({ url: `me/invitations/${id}/accept`, method: "POST" }),
      async onQueryStarted(_id, { dispatch, queryFulfilled }) {
        const result = await queryFulfilled.catch(() => null)
        if (result) clubEntered(dispatch, result.data)
      },
      invalidatesTags: ["Me"],
    }),
    declineInvitation: build.mutation<void, string>({
      query: (id) => ({ url: `me/invitations/${id}`, method: "DELETE" }),
      async onQueryStarted(id, { dispatch, queryFulfilled }) {
        const result = await queryFulfilled.catch(() => null)
        if (!result) return
        dispatch(
          authApi.util.updateQueryData("getMe", undefined, (me) => {
            if (me) me.invitations = me.invitations.filter((i) => i.id !== id)
          })
        )
      },
      // Only the newest few are sent at once, so there may be a next one.
      invalidatesTags: ["Me"],
    }),
  }),
})

export const {
  useAcceptInvitationMutation,
  useDeclineInvitationMutation,
  useGetJoinPreviewQuery,
  useJoinWorkspaceMutation,
} = joinApi
