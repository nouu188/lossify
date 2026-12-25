import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/** A label that finds no room goes on in a second line: large text on a phone, long names. */
const buttonVariants = cva(
  "group/button inline-flex max-w-full shrink-0 items-center justify-center rounded-full border border-transparent text-center text-sm font-semibold transition-[color,background-color,border-color,opacity,transform] duration-(--duration-fast) ease-(--ease-standard) select-none disabled:pointer-events-none disabled:opacity-50 aria-disabled:opacity-50 aria-invalid:border-destructive motion-safe:active:not-aria-disabled:scale-[0.97] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-[color-mix(in_oklch,var(--primary),var(--foreground)_14%)]",
        outline:
          "border-foreground/25 bg-transparent hover:border-foreground/50 hover:bg-muted aria-expanded:bg-muted",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_8%)]",
        ghost: "hover:bg-muted aria-expanded:bg-muted",
        destructive:
          "bg-destructive/12 text-destructive-text hover:bg-destructive/20",
        link: "rounded-sm text-ink-text underline-offset-4 hover:underline",
        /** On a coloured cover (ink-field). */
        ink: "bg-on-ink text-ink hover:bg-[color-mix(in_oklch,var(--on-ink),var(--ink)_12%)]",
        "ink-outline":
          "border-on-ink/45 text-on-ink hover:border-on-ink hover:bg-[color-mix(in_srgb,var(--ink),black_12%)] aria-expanded:bg-[color-mix(in_srgb,var(--ink),black_12%)]",
        "ink-ghost":
          "text-on-ink hover:bg-[color-mix(in_srgb,var(--ink),black_12%)] aria-expanded:bg-[color-mix(in_srgb,var(--ink),black_12%)]",
      },
      size: {
        default:
          "min-h-10 gap-2 px-4 py-1.5 has-data-[icon=inline-end]:pr-3.5 has-data-[icon=inline-start]:pl-3.5",
        xs: "min-h-7 gap-1 px-2.5 py-0.5 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "min-h-8 gap-1.5 px-3 py-1 text-[0.8125rem] has-data-[icon=inline-start]:pl-2.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "min-h-12 gap-2 px-6 py-2 text-base has-data-[icon=inline-start]:pl-5 [&_svg:not([class*='size-'])]:size-5",
        icon: "size-10 max-w-none [&_svg:not([class*='size-'])]:size-[1.125rem]",
        "icon-xs": "size-7 max-w-none [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-8 max-w-none",
        "icon-lg": "size-12 max-w-none [&_svg:not([class*='size-'])]:size-5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      // Not a native button here always means a link that looks like one. Screen readers should call it a link.
      role={props.nativeButton === false ? "link" : undefined}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
