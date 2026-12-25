import type { Cover } from "@/contracts/api"
import { CoverArt } from "@/components/shared/cover-art"
import { cn } from "@/lib/utils"

const SIZES = { xs: "size-6", sm: "size-10", md: "size-13", lg: "size-20" }

/** The small square cover used in rows, menus and the sidebar. */
export function CoverThumb({
  cover,
  size = "md",
  className,
}: {
  cover: Cover
  size?: keyof typeof SIZES
  className?: string
}) {
  return (
    <CoverArt
      cover={cover}
      className={cn("shrink-0 rounded-cover", SIZES[size], className)}
    />
  )
}
