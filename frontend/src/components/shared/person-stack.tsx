import { MemberAvatar } from "@/components/shared/member-avatar"
import { cn } from "@/lib/utils"

export interface StackPerson {
  memberId: string
  name: string
  avatarUrl?: string | null
}

/** Overlapping faces, "+3" for the rest. The full list of names is read out. */
export function PersonStack({
  people,
  max = 4,
  size = "sm",
  className,
}: {
  people: StackPerson[]
  max?: number
  size?: "sm" | "default"
  className?: string
}) {
  // "+1" would take the same room as the last face.
  const shown = people.length > max ? people.slice(0, max - 1) : people
  const rest = people.length - shown.length
  return (
    <span
      className={cn("flex items-center", className)}
      title={people.map((p) => p.name).join(", ")}
    >
      <span className="sr-only">{people.map((p) => p.name).join(", ")}</span>
      <span aria-hidden="true" className="flex -space-x-1">
        {shown.map((p) => (
          <MemberAvatar
            key={p.memberId}
            name={p.name}
            avatarUrl={p.avatarUrl}
            size={size}
            className="ring-2 ring-background"
          />
        ))}
      </span>
      {rest > 0 && (
        <span
          aria-hidden="true"
          className="ml-1.5 text-xs font-medium text-muted-foreground"
        >
          +{rest}
        </span>
      )}
    </span>
  )
}
