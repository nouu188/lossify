import type {
  AddMembersByEmailInput,
  AddMembersResultDto,
  CalendarLinkDto,
  InviteDto,
  ListedMemberDto,
  MemberDto,
  NamedPartsDto,
  NamePartsInput,
  PartNameDto,
  TakeBackInput,
  TakeBackResultDto,
  UpdateMemberInput,
  UpdateWorkspaceInput,
  WorkspaceDto,
} from "@/contracts/api"
import { api } from "@/app/api/base-api"
import type { Language } from "@/contracts/language"

/**
 * The server's events are marked as this tab's own, so it skips them: load everything that somebody who is not in the
 * club any more can appear in again.
 */
const EVERYWHERE = [
  "Members",
  "SpaceMembers",
  "SpaceList",
  "Backstage",
  "Me",
  "Songs",
  "Rehearsals",
  "Gear",
  "Home",
  "SpaceAvailability",
] as const

export const workspaceApi = api.injectEndpoints({
  endpoints: (build) => ({
    getWorkspace: build.query<WorkspaceDto, string>({
      query: (wid) => ({ url: `workspaces/${wid}` }),
      providesTags: ["Workspace"],
    }),
    updateWorkspace: build.mutation<
      WorkspaceDto,
      { wid: string; body: UpdateWorkspaceInput }
    >({
      query: ({ wid, body }) => ({
        url: `workspaces/${wid}`,
        method: "PATCH",
        body,
      }),
      // The instruments stand in the order of the club's parts. It also says who may add backstage pictures, and Home has a
      // button for that.
      invalidatesTags: ["Workspace", "Me", "Ai", "Gear", "Backstage", "Home"],
    }),
    getPartNames: build.query<
      PartNameDto[],
      { wid: string; language: Language }
    >({
      query: ({ wid, language }) => ({
        url: `workspaces/${wid}/parts/names`,
        params: { language },
      }),
      providesTags: ["Workspace", "Members", "Songs"],
      // A song that was edited meanwhile can hold another name.
      keepUnusedDataFor: 0,
    }),
    nameParts: build.mutation<NamedPartsDto, { wid: string } & NamePartsInput>({
      query: ({ wid, ...body }) => ({
        url: `workspaces/${wid}/parts/names`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Workspace", "Ai", ...EVERYWHERE],
    }),
    resetInviteLink: build.mutation<InviteDto, string>({
      query: (wid) => ({
        url: `workspaces/${wid}/invite-link`,
        method: "POST",
      }),
      invalidatesTags: ["Workspace"],
    }),
    disableInviteLink: build.mutation<void, string>({
      query: (wid) => ({
        url: `workspaces/${wid}/invite-link`,
        method: "DELETE",
      }),
      invalidatesTags: ["Workspace"],
    }),
    getCalendarLink: build.query<CalendarLinkDto, string>({
      query: (wid) => ({ url: `workspaces/${wid}/calendar-link` }),
      providesTags: ["CalendarLink"],
    }),
    resetCalendarLink: build.mutation<CalendarLinkDto, string>({
      query: (wid) => ({
        url: `workspaces/${wid}/calendar-link`,
        method: "POST",
      }),
      invalidatesTags: ["CalendarLink"],
    }),
    disableCalendarLink: build.mutation<void, string>({
      query: (wid) => ({
        url: `workspaces/${wid}/calendar-link`,
        method: "DELETE",
      }),
      invalidatesTags: ["CalendarLink"],
    }),
    listMembers: build.query<ListedMemberDto[], string>({
      query: (wid) => ({ url: `workspaces/${wid}/members` }),
      providesTags: ["Members"],
    }),
    addMembersByEmail: build.mutation<
      AddMembersResultDto,
      { wid: string; body: AddMembersByEmailInput }
    >({
      query: ({ wid, body }) => ({
        url: `workspaces/${wid}/members`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Members"],
    }),
    updateMember: build.mutation<
      MemberDto,
      { wid: string; memberId: string; body: UpdateMemberInput }
    >({
      query: ({ wid, memberId, body }) => ({
        url: `workspaces/${wid}/members/${memberId}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Members", "Me", "SpaceMembers"],
    }),
    removeMember: build.mutation<void, { wid: string; memberId: string }>({
      query: ({ wid, memberId }) => ({
        url: `workspaces/${wid}/members/${memberId}`,
        method: "DELETE",
      }),
      // The club too, because its invite link is off now.
      invalidatesTags: ["Workspace", ...EVERYWHERE],
    }),
    takeBackInvitations: build.mutation<
      TakeBackResultDto,
      { wid: string } & TakeBackInput
    >({
      query: ({ wid, memberIds }) => ({
        url: `workspaces/${wid}/invitations/take-back`,
        method: "POST",
        body: { memberIds },
      }),
      invalidatesTags: [...EVERYWHERE],
    }),
  }),
})

export const {
  useGetWorkspaceQuery,
  useLazyGetWorkspaceQuery,
  useUpdateWorkspaceMutation,
  useGetPartNamesQuery,
  useNamePartsMutation,
  useResetInviteLinkMutation,
  useDisableInviteLinkMutation,
  useGetCalendarLinkQuery,
  useResetCalendarLinkMutation,
  useDisableCalendarLinkMutation,
  useListMembersQuery,
  useAddMembersByEmailMutation,
  useUpdateMemberMutation,
  useRemoveMemberMutation,
  useTakeBackInvitationsMutation,
} = workspaceApi
