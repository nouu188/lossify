import { Navigate, Outlet } from "react-router-dom"

import { useAppSelector } from "@/app/hooks"

export function AdminGuard() {
  const role = useAppSelector((state) => state.session.role)

  return role === "admin" ? <Outlet /> : <Navigate to="/app/spaces" replace />
}
