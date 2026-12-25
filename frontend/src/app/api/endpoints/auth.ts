import type {
  AuthConfigDto,
  DevLoginInput,
  GoogleLoginInput,
  MeDto,
  MembershipDto,
} from "@/contracts/api"
import type { Language } from "@/contracts/language"
import { api } from "@/app/api/base-api"
import { dropEarlyResponses } from "@/app/api/early-response"
import { personLoggedOut, personSignedIn } from "@/app/session/device-owner"
import type { AppDispatch } from "@/app/store"
import {
  loggedOut,
  sessionOpened,
  workspaceSelected,
} from "@/features/app-state/app-state-slice"
import { notify } from "@/lib/notify"
import { forgetLineups } from "@/lib/stage-memory"

export interface LogoutOptions {
  /** Ends this person's sessions on every device, not only this one. */
  everywhere?: boolean
}

interface SignIn {
  dispatch: AppDispatch
  queryFulfilled: Promise<{ data: MeDto }>
}

/** Empties the cache for the next person, or for nobody, and takes away the messages for the last one. */
function changePerson(dispatch: AppDispatch, me: MeDto | null) {
  notify.clear()
  dropEarlyResponses()
  dispatch(api.util.resetApiState())
  dispatch(authApi.util.upsertQueryData("getMe", undefined, me))
  dispatch(me ? sessionOpened() : loggedOut())
}

/** What every way of signing in does once it worked. Failures are reported by the mutation hook. */
async function startSession(
  _credentials: unknown,
  { dispatch, queryFulfilled }: SignIn
) {
  const result = await queryFulfilled.catch(() => null)
  if (!result) return
  personSignedIn(result.data.user.id)
  changePerson(dispatch, result.data)
}

/**
 * After starting or joining a club. The session has to know it before a page of the club opens: with the old answer
 * the guard would send the person back to "no club". The device may still remember a club of somebody else.
 */
export function clubEntered(dispatch: AppDispatch, membership: MembershipDto) {
  dispatch(workspaceSelected(membership.workspaceId))
  dispatch(
    authApi.util.updateQueryData("getMe", undefined, (me) => {
      if (!me) return
      me.canStartClub = false
      // An invite link takes the place that an invitation by email kept.
      me.invitations = me.invitations.filter(
        ({ id }) => id !== membership.memberId
      )
      if (me.memberships.every((m) => m.memberId !== membership.memberId))
        me.memberships.push(membership)
    })
  )
}

export const authApi = api.injectEndpoints({
  endpoints: (build) => ({
    getAuthConfig: build.query<AuthConfigDto, void>({
      query: () => ({ url: "auth/config" }),
    }),
    /** null after logging out on this device. */
    getMe: build.query<MeDto | null, void>({
      query: () => ({ url: "me" }),
      providesTags: ["Me"],
      async onQueryStarted(_none, { dispatch, queryFulfilled }) {
        const me = (await queryFulfilled.catch(() => null))?.data
        if (!me) return
        dispatch(sessionOpened())
        // Saved setlists of a club that has removed them go with it.
        forgetLineups((_show, club) =>
          club
            ? me.memberships.every((m) => m.workspaceId !== club)
            : me.memberships.length === 0
        )
      },
    }),
    saveLanguage: build.mutation<void, { language: Language }>({
      query: (body) => ({ url: "me", method: "PATCH", body }),
      async onQueryStarted({ language }, { dispatch, queryFulfilled }) {
        const done = await queryFulfilled.catch(() => null)
        if (!done) return
        dispatch(
          authApi.util.updateQueryData("getMe", undefined, (me) => {
            if (me) me.user.language = language
          })
        )
      },
    }),
    devLogin: build.mutation<MeDto, DevLoginInput>({
      query: (body) => ({ url: "auth/dev-login", method: "POST", body }),
      onQueryStarted: startSession,
    }),
    googleLogin: build.mutation<MeDto, GoogleLoginInput>({
      query: (body) => ({ url: "auth/google", method: "POST", body }),
      onQueryStarted: startSession,
    }),
    logout: build.mutation<void, LogoutOptions | void>({
      query: (options) => ({
        url: options?.everywhere ? "auth/logout-everywhere" : "auth/logout",
        method: "POST",
      }),
      async onQueryStarted(_options, { dispatch, queryFulfilled }) {
        // Until the server confirms it the person is still logged in, and so is their data still theirs.
        const done = await queryFulfilled.then(
          () => true,
          () => false
        )
        if (!done) return
        personLoggedOut()
        changePerson(dispatch, null)
      },
    }),
  }),
})

export const {
  useGetAuthConfigQuery,
  useGetMeQuery,
  useSaveLanguageMutation,
  useDevLoginMutation,
  useGoogleLoginMutation,
  useLogoutMutation,
} = authApi
