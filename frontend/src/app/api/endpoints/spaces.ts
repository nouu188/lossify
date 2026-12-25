import type {
  AddSpaceMembersInput,
  AddSpaceMembersResultDto,
  CreateSpaceInput,
  MemberImpactDto,
  RemoveSpaceMemberResultDto,
  RestoreSpaceMemberResultDto,
  SpaceDto,
  SpaceMemberDto,
  SpaceSummaryDto,
  TakeBackInput,
  TakeBackResultDto,
  UpdateSpaceInput,
  UpdateSpaceMemberInput,
} from "@/contracts/api"
import type { InvalidateTag } from "@/app/api/tags"
import { api } from "@/app/api/base-api"
import { forgetLineups } from "@/lib/stage-memory"
import { languageNow } from "@/texts"

/** Every tag that depends on who is in a show. */
const membershipTags = (sid: string): InvalidateTag[] => [
  "Members",
  "SpaceList",
  "Home",
  { type: "SpaceMembers", id: sid },
  { type: "Space", id: sid },
  { type: "Backstage", id: sid },
  { type: "Songs", id: sid },
  { type: "Rehearsals", id: sid },
  { type: "RehearsalPolls", id: sid },
  { type: "Gear", id: sid },
  // It lists the free time of everybody in the show.
  { type: "SpaceAvailability", id: sid },
]

export const spacesApi = api.injectEndpoints({
  endpoints: (build) => ({
    listSpaces: build.query<SpaceSummaryDto[], string>({
      query: (wid) => ({ url: `workspaces/${wid}/spaces` }),
      providesTags: ["SpaceList"],
      // Whoever was taken out of a show must not find its setlist on this device either.
      async onQueryStarted(wid, { queryFulfilled }) {
        const shows = (await queryFulfilled.catch(() => null))?.data
        if (shows)
          forgetLineups(
            (id, club) =>
              (club ?? wid) === wid && shows.every((show) => show.id !== id)
          )
      },
    }),
    createSpace: build.mutation<
      SpaceDto,
      { wid: string; body: CreateSpaceInput }
    >({
      query: ({ wid, body }) => ({
        url: `workspaces/${wid}/spaces`,
        method: "POST",
        // The first section gets a name in it.
        body: { ...body, language: languageNow() },
      }),
      invalidatesTags: ["SpaceList", "Members", "Home"],
    }),
    getSpace: build.query<SpaceDto, string>({
      query: (sid) => ({ url: `spaces/${sid}` }),
      providesTags: (_result, _error, sid) => [{ type: "Space", id: sid }],
    }),
    updateSpace: build.mutation<
      SpaceDto,
      { sid: string; body: UpdateSpaceInput }
    >({
      query: ({ sid, body }) => ({
        url: `spaces/${sid}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_result, _error, { sid }) => [
        { type: "Space", id: sid },
        // Of every show: they end by its date, and the next show at the same place shows what was kept.
        "Backstage",
        "SpaceList",
        "Members",
        "Home",
        // A new date can begin or end what its admins may do in the club.
        "Me",
        // What was decided for the old day or venue counts no longer.
        { type: "Gear", id: sid },
      ],
    }),
    deleteSpace: build.mutation<void, string>({
      query: (sid) => ({ url: `spaces/${sid}`, method: "DELETE" }),
      invalidatesTags: ["SpaceList", "Members", "Home"],
    }),
    listSpaceMembers: build.query<SpaceMemberDto[], string>({
      query: (sid) => ({ url: `spaces/${sid}/members` }),
      providesTags: (_result, _error, sid) => [
        { type: "SpaceMembers", id: sid },
      ],
    }),
    addSpaceMembers: build.mutation<
      AddSpaceMembersResultDto,
      { sid: string; body: AddSpaceMembersInput }
    >({
      query: ({ sid, body }) => ({
        url: `spaces/${sid}/members`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_result, _error, { sid }) => membershipTags(sid),
    }),
    /** Undoes addSpaceMembers. Whoever has a part or an answer in the show by now stays. */
    takeBackSpaceMembers: build.mutation<
      TakeBackResultDto,
      { sid: string; body: TakeBackInput }
    >({
      query: ({ sid, body }) => ({
        url: `spaces/${sid}/members/take-back`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_result, _error, { sid }) => membershipTags(sid),
    }),
    updateSpaceMember: build.mutation<
      SpaceMemberDto,
      { sid: string; memberId: string; body: UpdateSpaceMemberInput }
    >({
      query: ({ sid, memberId, body }) => ({
        url: `spaces/${sid}/members/${memberId}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_result, _error, { sid }) => membershipTags(sid),
    }),
    removeSpaceMember: build.mutation<
      RemoveSpaceMemberResultDto,
      { sid: string; memberId: string }
    >({
      query: ({ sid, memberId }) => ({
        url: `spaces/${sid}/members/${memberId}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, { sid }) => membershipTags(sid),
    }),
    /** Undoes a removal. `undoId` comes from its answer and works for a quarter of an hour. */
    restoreSpaceMember: build.mutation<
      RestoreSpaceMemberResultDto,
      { sid: string; memberId: string; undoId: string }
    >({
      query: ({ sid, memberId, undoId }) => ({
        url: `spaces/${sid}/members/${memberId}/restore`,
        method: "POST",
        body: { undoId },
      }),
      invalidatesTags: (_result, _error, { sid }) => membershipTags(sid),
    }),
    getMemberImpact: build.query<
      MemberImpactDto,
      { sid: string; memberId: string }
    >({
      query: ({ sid, memberId }) => ({
        url: `spaces/${sid}/members/${memberId}/impact`,
      }),
      keepUnusedDataFor: 0,
    }),
  }),
})

export const {
  useListSpacesQuery,
  useCreateSpaceMutation,
  useGetSpaceQuery,
  useUpdateSpaceMutation,
  useDeleteSpaceMutation,
  useListSpaceMembersQuery,
  useAddSpaceMembersMutation,
  useTakeBackSpaceMembersMutation,
  useUpdateSpaceMemberMutation,
  useRemoveSpaceMemberMutation,
  useRestoreSpaceMemberMutation,
  useGetMemberImpactQuery,
  useLazyGetMemberImpactQuery,
  useLazyListSpaceMembersQuery,
} = spacesApi
