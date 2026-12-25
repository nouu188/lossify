import { cn } from "@/lib/utils"

/**
 * Mark: a lacquer song sheet with two waves, the second printed slightly off, as on a two-plate cover. In a container
 * with too little room for the whole word there is only the mark.
 */
export function LossifyLogo({
  className,
  withWordmark = false,
}: {
  className?: string
  withWordmark?: boolean
}) {
  return (
    <span className="inline-flex items-center gap-2.5" data-ink="lacquer">
      <svg
        viewBox="0 0 32 32"
        aria-hidden="true"
        className={cn("size-8 shrink-0 rounded-cover", className)}
      >
        <rect width="32" height="32" fill="var(--ink)" />
        <path
          d="M-2 13q4.5-8 9 0t9 0 9 0 9 0"
          fill="none"
          stroke="var(--pop)"
          strokeWidth="4"
        />
        <path
          d="M-2 21q4.5-8 9 0t9 0 9 0 9 0"
          fill="none"
          stroke="var(--on-ink)"
          strokeWidth="4"
        />
        <path
          d="M-2 29q4.5-8 9 0t9 0 9 0 9 0"
          fill="none"
          stroke="var(--on-ink)"
          strokeWidth="4"
        />
      </svg>
      {withWordmark && (
        <span className="font-poster text-2xl leading-none @max-[8rem]:hidden">
          Lossify
        </span>
      )}
    </span>
  )
}
