import type { LucideIcon } from "lucide-react"
import type { ComponentProps } from "react"

import { Button } from "@/components/ui/button"
import { linkHost } from "@/contracts/links"
import { cn } from "@/lib/utils"

/** A link that somebody in the club added. It names the site it leads to, and never cuts that name short. */
export function OutsideLink({
  href,
  icon: Icon,
  children,
  variant = "outline",
  className,
  ...button
}: { href: string; icon: LucideIcon } & Pick<
  ComponentProps<typeof Button>,
  "children" | "variant" | "size" | "className"
>) {
  return (
    <Button
      {...button}
      variant={variant}
      nativeButton={false}
      render={<a href={href} target="_blank" rel="noreferrer" />}
      className={cn(
        "h-auto min-h-10 max-w-full py-1 text-left whitespace-normal pointer-coarse:min-h-11",
        className
      )}
    >
      <Icon data-icon="inline-start" aria-hidden="true" />
      <span className="flex min-w-0 flex-wrap gap-x-1.5 wrap-anywhere">
        {children}{" "}
        <span
          className={cn(
            "min-w-0 font-normal",
            variant === "outline" && "text-muted-foreground"
          )}
        >
          {linkHost(href)}
        </span>
      </span>
    </Button>
  )
}
