import type { ComponentType } from "react"
import { createBrowserRouter, Navigate } from "react-router-dom"

import { memberPages } from "@/app/member-pages"
import { RouteFallback } from "@/app/route-fallback"
import { RootRedirect } from "@/app/session/root-redirect"
import { RequireAuth } from "@/app/session/require-auth"
import { RequireClubAdmin } from "@/app/session/require-club-admin"
import { SongRedirect } from "@/app/song-redirect"
import { AppLayout, type ShellHandle } from "@/layouts/app-layout"
import { OverPages } from "@/layouts/over-pages"
import { PublicLayout } from "@/layouts/public-layout"
import { SignedIn } from "@/layouts/signed-in"
import NotFoundPage from "@/pages/public/not-found-page"
import RouteErrorPage from "@/pages/public/route-error-page"
import { pageTexts } from "@/texts"
import type { Pack } from "@/texts/packs"

/** Every page module default-exports its component. */
type PageModule = { default: ComponentType }
/** The page and the packs of texts that it uses, besides those of all pages. build/first-screen.ts has the same list. */
const lazyPage =
  (load: () => Promise<PageModule>, ...packs: Pack[]) =>
  async () => {
    const [page] = await Promise.all([load(), pageTexts(...packs)])
    return { Component: page.default }
  }
const editor = () => import("@/pages/show/rehearsals/rehearsal-editor-page")

const FOCUS: ShellHandle = { focus: true }
/** The planner has its own bar at the bottom. */
const PLANNER: ShellHandle = { focus: true, dock: false }

export const router = createBrowserRouter([
  { path: "/", element: <RootRedirect />, HydrateFallback: RouteFallback },
  {
    element: <PublicLayout />,
    HydrateFallback: RouteFallback,
    errorElement: <RouteErrorPage />,
    children: [
      {
        path: "login",
        lazy: lazyPage(() => import("@/pages/public/login-page")),
      },
      {
        path: "join/:code",
        lazy: lazyPage(() => import("@/pages/public/join-page")),
      },
      {
        path: "start",
        lazy: lazyPage(() => import("@/pages/start/start-page")),
      },
      {
        path: "privacy",
        lazy: lazyPage(() => import("@/pages/public/privacy-page")),
      },
      {
        path: "no-club",
        element: <RequireAuth allowNoClub />,
        children: [
          {
            index: true,
            lazy: lazyPage(() => import("@/pages/public/no-club-page")),
          },
        ],
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
  {
    path: "app",
    element: (
      <RequireAuth>
        <SignedIn />
      </RequireAuth>
    ),
    HydrateFallback: RouteFallback,
    errorElement: <RouteErrorPage />,
    children: [
      // Full screen on purpose: nothing but the running order, readable from a music stand.
      {
        path: "shows/:spaceId/stage",
        lazy: lazyPage(memberPages.stage, "show"),
      },
      {
        element: <OverPages />,
        children: [
          // One picture after the other, also for people of the club who are not in the show.
          {
            path: "shows/:spaceId/pictures/sort",
            lazy: lazyPage(memberPages.sort, "pictures"),
          },
          {
            path: "shows/:spaceId/pictures/camera",
            lazy: lazyPage(memberPages.camera, "pictures"),
          },
        ],
      },
      {
        element: <AppLayout />,
        children: [
          { index: true, lazy: lazyPage(memberPages.home) },
          {
            path: "welcome",
            lazy: lazyPage(() => import("@/pages/welcome/welcome-page")),
          },
          { path: "shows", lazy: lazyPage(memberPages.shows) },
          {
            path: "shows/:spaceId",
            lazy: lazyPage(memberPages.show, "show"),
            children: [
              { index: true, element: <Navigate to="lineup" replace /> },
              { path: "lineup", lazy: lazyPage(memberPages.lineup, "show") },
              // The other view of the tab Setlist.
              { path: "lineup/gear", lazy: lazyPage(memberPages.gear, "show") },
              { path: "ideas", lazy: lazyPage(memberPages.ideas, "show") },
              {
                path: "rehearsals",
                lazy: lazyPage(memberPages.rehearsals, "show"),
              },
              { path: "people", lazy: lazyPage(memberPages.people, "show") },
              {
                path: "pictures",
                lazy: lazyPage(memberPages.pictures, "show", "pictures"),
              },
            ],
          },
          // One page per song, wherever it was opened from. It takes the whole phone screen.
          {
            path: "shows/:spaceId/songs/:songId",
            handle: FOCUS,
            lazy: lazyPage(memberPages.song, "show"),
          },
          { path: "shows/:spaceId/lineup/:songId", element: <SongRedirect /> },
          { path: "shows/:spaceId/ideas/:songId", element: <SongRedirect /> },
          {
            path: "shows/:spaceId/rehearsals/new",
            handle: PLANNER,
            lazy: lazyPage(editor, "show"),
          },
          {
            path: "shows/:spaceId/rehearsals/:rehearsalId/edit",
            handle: PLANNER,
            lazy: lazyPage(editor, "show"),
          },
          {
            path: "shows/:spaceId/rehearsals/:rehearsalId/again",
            handle: PLANNER,
            lazy: lazyPage(editor, "show"),
          },
          {
            path: "shows/:spaceId/rehearsals/choosing/:pollId/edit",
            handle: PLANNER,
            lazy: lazyPage(editor, "show"),
          },
          {
            path: "shows/:spaceId/setlist",
            lazy: lazyPage(
              () => import("@/pages/show/setlist/setlist-page"),
              "show"
            ),
          },
          {
            path: "club",
            lazy: lazyPage(() => import("@/pages/club/club-layout"), "club"),
            children: [
              {
                index: true,
                lazy: lazyPage(
                  () => import("@/pages/club/overview/overview-page"),
                  "club"
                ),
              },
              {
                path: "people",
                lazy: lazyPage(
                  () => import("@/pages/club/people/club-people-page"),
                  "club",
                  "show"
                ),
              },
              {
                path: "charts",
                lazy: lazyPage(
                  () => import("@/pages/club/charts/charts-page"),
                  "club"
                ),
              },
              {
                element: <RequireClubAdmin />,
                children: [
                  {
                    path: "history",
                    lazy: lazyPage(
                      () => import("@/pages/club/history/history-page"),
                      "club"
                    ),
                  },
                  {
                    path: "settings",
                    lazy: lazyPage(
                      () => import("@/pages/club/settings/settings-page"),
                      "club",
                      "ai"
                    ),
                  },
                ],
              },
            ],
          },
          {
            path: "ai/about",
            lazy: lazyPage(() => import("@/pages/ai/about-ai-page"), "ai"),
          },
          { path: "me", lazy: lazyPage(memberPages.me, "ai") },
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
])
