import type {
  AnsweredRequestsDto,
  AnswerRequestsInput,
  AskLinkDto,
  AskToJoinInput,
  JoinPreviewDto,
  JoinRequestDto,
} from "@/contracts/api"
import { api } from "@/app/api/base-api"
import { joinApi } from "@/app/api/endpoints/join"

/** Asking to join a club from a public post, and what its admins do with that. */
const joinRequestsApi = api.injectEndpoints({
  endpoints: (build) => ({
    /** The answer is the page as it is now: they wait, or the club takes no requests any more, or they are in. */
    askToJoin: build.mutation<
      JoinPreviewDto,
      { code: string; body: AskToJoinInput }
    >({
      query: ({ code, body }) => ({
        url: `join/${encodeURIComponent(code)}/request`,
        method: "POST",
        body,
      }),
      async onQueryStarted({ code }, { dispatch, queryFulfilled }) {
        const result = await queryFulfilled.catch(() => null)
        if (result)
          dispatch(
            joinApi.util.upsertQueryData("getJoinPreview", code, result.data)
          )
      },
      invalidatesTags: ["Me"],
    }),
    /** Says nothing about what was there: the club may have accepted them in the same moment. */
    withdrawRequest: build.mutation<void, string>({
      query: (id) => ({ url: `me/join-requests/${id}`, method: "DELETE" }),
      invalidatesTags: ["Me", "JoinPreview"],
    }),

    listJoinRequests: build.query<JoinRequestDto[], string>({
      query: (wid) => ({ url: `workspaces/${wid}/join-requests` }),
      providesTags: ["JoinRequests"],
    }),
    answerRequests: build.mutation<
      AnsweredRequestsDto,
      { wid: string } & AnswerRequestsInput
    >({
      query: ({ wid, ...body }) => ({
        url: `workspaces/${wid}/join-requests/answer`,
        method: "POST",
        body,
      }),
      async onQueryStarted({ wid, ids, answer }, { dispatch, queryFulfilled }) {
        const result = await queryFulfilled.catch(() => null)
        // Also those the answer does not name: they were not waiting any more.
        if (result && answer !== "wait")
          dispatch(
            joinRequestsApi.util.updateQueryData(
              "listJoinRequests",
              wid,
              (list) => list.filter((request) => !ids.includes(request.id))
            )
          )
      },
      // A refusal says that something was different: the club is full, or the reader is no admin any more.
      invalidatesTags: (_result, _error, { answer }) =>
        answer === "accept"
          ? ["JoinRequests", "Members", "SpaceMembers"]
          : ["JoinRequests"],
    }),
    /** Makes the link, or brings back the one that was off. */
    turnOnAskLink: build.mutation<AskLinkDto, string>({
      query: (wid) => ({ url: `workspaces/${wid}/ask-link`, method: "POST" }),
      invalidatesTags: ["Workspace"],
    }),
    renewAskLink: build.mutation<AskLinkDto, string>({
      query: (wid) => ({
        url: `workspaces/${wid}/ask-link/renew`,
        method: "POST",
      }),
      invalidatesTags: ["Workspace"],
    }),
    turnOffAskLink: build.mutation<void, string>({
      query: (wid) => ({
        url: `workspaces/${wid}/ask-link`,
        method: "DELETE",
      }),
      invalidatesTags: ["Workspace"],
    }),
  }),
})

export const {
  useAskToJoinMutation,
  useWithdrawRequestMutation,
  useListJoinRequestsQuery,
  useAnswerRequestsMutation,
  useTurnOnAskLinkMutation,
  useRenewAskLinkMutation,
  useTurnOffAskLinkMutation,
} = joinRequestsApi
