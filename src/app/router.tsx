import { createBrowserRouter, Navigate } from "react-router-dom"

import { AppLayout } from "@/layouts/app-layout"
import { PublicLayout } from "@/layouts/public-layout"
import { AdminGuard } from "@/app/router/admin-guard"
import { BasicAppPage } from "@/pages/basic-app-page"
import { LandingPage } from "@/pages/public/landing-page"
import { LoginPage } from "@/pages/public/login-page"
import { NotFoundPage } from "@/pages/public/not-found-page"
import { ActivityPage } from "@/pages/spaces/space/activity/activity-page"
import { MembersPage } from "@/pages/spaces/space/members/members-page"
import { SpaceOverviewPage } from "@/pages/spaces/space/overview/overview-page"
import { PickingSongsPage } from "@/pages/spaces/space/picking-songs/picking-songs-page"
import { FinalizedSongsPage } from "@/pages/spaces/space/finalized-songs/finalized-songs-page"
import { SpaceLayout } from "@/pages/spaces/space/space-layout"
import { SpacesPage } from "@/pages/spaces/spaces-page"

export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [
      { index: true, element: <LandingPage /> },
      { path: "login", element: <LoginPage /> },
    ],
  },
  {
    path: "app",
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="spaces" replace /> },
      { path: "spaces", element: <SpacesPage /> },
      {
        path: "spaces/:spaceId",
        element: <SpaceLayout />,
        children: [
          { index: true, element: <Navigate to="overview" replace /> },
          { path: "overview", element: <SpaceOverviewPage /> },
          { path: "songs", element: <FinalizedSongsPage /> },
          { path: "songs/:spaceSongId", element: <FinalizedSongsPage /> },
          { path: "picking", element: <PickingSongsPage /> },
          { path: "members", element: <MembersPage /> },
          { path: "activity", element: <ActivityPage /> },
        ],
      },
      {
        path: "assignments",
        element: <BasicAppPage title="My Assignments" />,
      },
      { path: "members", element: <BasicAppPage title="Members" /> },
      { path: "profile", element: <BasicAppPage title="Profile" /> },
      {
        element: <AdminGuard />,
        children: [
          { path: "admin", element: <BasicAppPage title="Admin area" /> },
        ],
      },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
])
