import type { HomeDto } from "@/contracts/api"
import { api } from "@/app/api/base-api"
import { withWaiting } from "@/app/api/poll-answers"
import { withWaitingReplies } from "@/app/api/waiting-replies"

export const homeApi = api.injectEndpoints({
  endpoints: (build) => ({
    getHome: build.query<HomeDto, string>({
      query: (wid) => ({ url: `workspaces/${wid}/home` }),
      transformResponse: (home: HomeDto, meta) => ({
        ...home,
        shows: home.shows.map((show) => ({
          ...show,
          polls: show.polls.map(withWaiting),
          nextRehearsals: show.nextRehearsals.map((r) =>
            withWaitingReplies(r, meta?.askedAt)
          ),
        })),
      }),
      providesTags: ["Home"],
    }),
  }),
})

export const { useGetHomeQuery } = homeApi
