import * as React from "react"
import type { LucideIcon } from "lucide-react"

import { MUSICAL_ROLE_ICONS } from "@/components/shared/role-icons"

import { Badge } from "@/components/ui/badge"
import {
  MUSICAL_ROLE_COLORS,
  MUSICAL_ROLE_LABELS,
  type MusicalRole,
} from "@/domain/roles"
import { cn } from "@/lib/utils"

export function RoleIcon({
  role,
  className,
  ...props
}: { role: MusicalRole } & React.ComponentProps<LucideIcon>) {
  const Icon = MUSICAL_ROLE_ICONS[role]
  return (
    <Icon
      className={cn("shrink-0", className)}
      style={{ color: MUSICAL_ROLE_COLORS[role] }}
      aria-hidden="true"
      {...props}
    />
  )
}

/**
 * A musical role shown as instrument plus name. The icon and its color are
 * recognition aids; the label always carries the meaning, so the badge stays
 * readable without color.
 */
export function RoleBadge({
  role,
  showLabel = true,
  className,
}: {
  role: MusicalRole
  /** Hide the text only where the label is already adjacent. */
  showLabel?: boolean
  className?: string
}) {
  const label = MUSICAL_ROLE_LABELS[role]

  return (
    <Badge
      variant="outline"
      className={cn("gap-1.5", className)}
      aria-label={showLabel ? undefined : label}
    >
      <RoleIcon role={role} className="size-3" />
      {showLabel && label}
    </Badge>
  )
}

/**
 * Compact instrumentation summary for a song row: one colored icon per required
 * role, with the roles named for assistive technology and on hover.
 */
export function RoleIconRow({
  roles,
  className,
}: {
  roles: MusicalRole[]
  className?: string
}) {
  if (roles.length === 0) {
    return <span className="text-muted-foreground">—</span>
  }

  return (
    <span
      className={cn("inline-flex items-center gap-1", className)}
      title={roles.map((role) => MUSICAL_ROLE_LABELS[role]).join(", ")}
    >
      {roles.map((role, index) => (
        <RoleIcon key={`${role}-${index}`} role={role} className="size-3.5" />
      ))}
      <span className="sr-only">
        {roles.map((role) => MUSICAL_ROLE_LABELS[role]).join(", ")}
      </span>
    </span>
  )
}
