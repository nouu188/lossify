import { cn } from "@/lib/utils"

/** Two waves: the club's mark, not a face and not a person. They move while an answer is being written. */
export function AiMark({
  busy = false,
  className,
}: {
  busy?: boolean
  className?: string
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={cn(
        "size-6 shrink-0 overflow-hidden",
        busy && "ai-mark-busy",
        className
      )}
    >
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      >
        <path d="M-9 9q3-5 6 0t6 0 6 0 6 0 6 0 6 0 6 0" />
        <path d="M-9 16q3-5 6 0t6 0 6 0 6 0 6 0 6 0 6 0" />
      </g>
    </svg>
  )
}
