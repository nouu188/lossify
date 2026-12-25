import { ChevronLeft } from "lucide-react"
import { Link, type LinkProps } from "react-router-dom"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** The way back, at the top left of a page. It says the name of the place it leads to. */
export function BackLink({ className, children, ...link }: LinkProps) {
  return (
    <Button
      variant="ghost"
      nativeButton={false}
      render={<Link {...link} />}
      className={cn("-ml-3 min-w-0 shrink", className)}
    >
      <ChevronLeft data-icon="inline-start" aria-hidden="true" />
      <span className="truncate">{children}</span>
    </Button>
  )
}
