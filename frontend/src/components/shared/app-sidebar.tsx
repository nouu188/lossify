import {
  ClipboardList,
  LayoutGrid,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react"
import { NavLink, useLocation } from "react-router-dom"

import { useAppDispatch, useAppSelector } from "@/app/hooks"
import { LossifyLogo } from "@/components/shared/lossflow-logo"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar"
import { switchMockRole } from "@/features/session/session-slice"

const primaryItems = [
  { label: "Spaces", to: "/app/spaces", icon: LayoutGrid },
  { label: "My Assignments", to: "/app/assignments", icon: ClipboardList },
  { label: "Members", to: "/app/members", icon: Users },
]

export function AppSidebar() {
  const dispatch = useAppDispatch()
  const location = useLocation()
  const role = useAppSelector((state) => state.session.role)
  const currentUser = useAppSelector(
    (state) => state.members.entities[state.session.currentUserId]
  )

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex h-10 items-center px-2 group-data-[collapsible=icon]:px-0">
          <LossifyLogo />
        </div>
        <div className="px-2 pb-2 group-data-[collapsible=icon]:hidden">
          <p className="truncate text-xs font-medium">Lossless</p>
          <p className="truncate text-xs text-muted-foreground">Music Club</p>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {primaryItems.map((item) => (
                <SidebarMenuItem key={item.to}>
                  <SidebarMenuButton
                    render={<NavLink to={item.to} />}
                    tooltip={item.label}
                    isActive={location.pathname.startsWith(item.to)}
                  >
                    <item.icon />
                    <span>{item.label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {role === "admin" && (
          <SidebarGroup>
            <SidebarGroupLabel>Management</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    render={<NavLink to="/app/admin" />}
                    tooltip="Admin area"
                    isActive={location.pathname.startsWith("/app/admin")}
                  >
                    <ShieldCheck />
                    <span>Admin area</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              render={<NavLink to="/app/profile" />}
              tooltip="Profile and settings"
              isActive={location.pathname.startsWith("/app/profile")}
            >
              <Settings />
              <span>Profile</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <div className="flex items-center gap-2 px-2 py-1 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
          <Avatar className="size-8">
            <AvatarFallback>{currentUser?.initials ?? "LF"}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
            <p className="truncate text-xs font-medium">
              {currentUser?.name ?? "Lossless member"}
            </p>
            <Badge
              variant={role === "admin" ? "info" : "outline"}
              className="mt-1 capitalize"
            >
              {role}
            </Badge>
          </div>
          <Button
            type="button"
            size="xs"
            variant="ghost"
            className="group-data-[collapsible=icon]:hidden"
            aria-label={`Preview as ${role === "admin" ? "member" : "admin"}`}
            onClick={() =>
              dispatch(switchMockRole(role === "admin" ? "member" : "admin"))
            }
          >
            Switch role
          </Button>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
