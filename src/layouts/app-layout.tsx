import { Outlet } from "react-router-dom"

import { useAppDispatch, useAppSelector } from "@/app/hooks"
import { AppHeader } from "@/components/shared/app-header"
import { AppSidebar } from "@/components/shared/app-sidebar"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { sidebarOpenChanged } from "@/features/ui-preferences/ui-preferences-slice"

export function AppLayout() {
  const dispatch = useAppDispatch()
  const isSidebarOpen = useAppSelector(
    (state) => state.uiPreferences.isSidebarOpen
  )

  return (
    <SidebarProvider
      open={isSidebarOpen}
      onOpenChange={(open) => dispatch(sidebarOpenChanged(open))}
    >
      <AppSidebar />
      <SidebarInset>
        <AppHeader />
        <main className="min-w-0 flex-1 px-4 py-6 md:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-7xl">
            <Outlet />
          </div>
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
