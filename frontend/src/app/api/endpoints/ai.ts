import type {
  AiConversationDto,
  AiProposalDto,
  AiReportDto,
  AiStatusDto,
  ReportAiMessageInput,
  UpdateMyAiInput,
} from "@/contracts/ai"
import { api } from "@/app/api/base-api"

/** The streamed answer itself is not a query: see features/ai/start-run.ts. */
export const aiApi = api.injectEndpoints({
  endpoints: (build) => ({
    getAiStatus: build.query<AiStatusDto, string>({
      query: (wid) => ({ url: `workspaces/${wid}/ai` }),
      providesTags: ["Ai"],
    }),
    updateMyAi: build.mutation<
      AiStatusDto,
      { wid: string; body: UpdateMyAiInput }
    >({
      query: ({ wid, body }) => ({
        url: `workspaces/${wid}/ai/me`,
        method: "PUT",
        body,
      }),
      invalidatesTags: ["Ai"],
    }),
    getAiConversation: build.query<AiConversationDto | null, string>({
      query: (wid) => ({ url: `workspaces/${wid}/ai/conversation` }),
      providesTags: ["AiConversation"],
    }),
    applyAiProposal: build.mutation<
      AiProposalDto,
      { wid: string; proposalId: string }
    >({
      query: ({ wid, proposalId }) => ({
        url: `workspaces/${wid}/ai/proposals/${proposalId}/apply`,
        method: "POST",
      }),
      // This tab ignores the realtime echo of its own change, so it refreshes the show itself.
      invalidatesTags: (proposal) =>
        proposal
          ? [
              "AiConversation",
              "Home",
              "SpaceList",
              { type: "Space", id: proposal.spaceId },
              { type: "Songs", id: proposal.spaceId },
              { type: "Rehearsals", id: proposal.spaceId },
              "RehearsalPolls",
              { type: "Gear", id: proposal.spaceId },
              // A rehearsal it books takes time from the people who are called.
              { type: "SpaceAvailability", id: proposal.spaceId },
              "ClubStats",
            ]
          : ["AiConversation"],
    }),
    discardAiProposal: build.mutation<
      AiProposalDto,
      { wid: string; proposalId: string }
    >({
      query: ({ wid, proposalId }) => ({
        url: `workspaces/${wid}/ai/proposals/${proposalId}/discard`,
        method: "POST",
      }),
      invalidatesTags: ["AiConversation"],
    }),
    deleteAiHistory: build.mutation<void, string>({
      query: (wid) => ({
        url: `workspaces/${wid}/ai/history`,
        method: "DELETE",
      }),
      invalidatesTags: ["AiConversation"],
    }),
    reportAiMessage: build.mutation<
      void,
      { wid: string; body: ReportAiMessageInput }
    >({
      query: ({ wid, body }) => ({
        url: `workspaces/${wid}/ai/reports`,
        method: "POST",
        body,
      }),
    }),
    listAiReports: build.query<AiReportDto[], string>({
      query: (wid) => ({ url: `workspaces/${wid}/ai/reports` }),
      providesTags: ["Ai"],
    }),
  }),
})

export const {
  useGetAiStatusQuery,
  useUpdateMyAiMutation,
  useGetAiConversationQuery,
  useApplyAiProposalMutation,
  useDiscardAiProposalMutation,
  useDeleteAiHistoryMutation,
  useReportAiMessageMutation,
  useListAiReportsQuery,
} = aiApi
