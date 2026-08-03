import { createBrowserRouter, Navigate } from "react-router-dom"

import { AppLayout } from "@/layouts/app-layout"
import { PublicLayout } from "@/layouts/public-layout"
import { AdminGuard } from "@/app/router/admin-guard"
import { BasicAppPage } from "@/pages/basic-app-page"
import { LandingPage } from "@/pages/public/landing-page"
import { LoginPage } from "@/pages/public/login-page"
import { NotFoundPage } from "@/pages/public/not-found-page"
import {
  ActivityPage,
  FinalizedSongsPage,
  MembersPage,
  PickingSongsPage,
  SpaceOverviewPage,
} from "@/pages/spaces/space/components"
import { SpaceLayout } from "@/pages/spaces/space"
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
