import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { coverFor } from "@/contracts/logic"
import { initialsOf } from "@/lib/initials"

/**
 * Photo, or initials on the person's own ink (same name, same colour everywhere). Only a picture: the name stands next
 * to it or is the name of the button, so screen readers skip it.
 */
export function MemberAvatar({
  name,
  avatarUrl,
  size = "default",
  className,
}: {
  name: string
  avatarUrl?: string | null
  size?: "default" | "sm" | "lg"
  className?: string
}) {
  return (
    <Avatar
      size={size}
      className={className}
      data-ink={coverFor(name).ink}
      aria-hidden="true"
    >
      {avatarUrl && <AvatarImage src={avatarUrl} alt="" />}
      <AvatarFallback>{initialsOf(name)}</AvatarFallback>
    </Avatar>
  )
}
