import type { ComponentProps, CSSProperties } from "react"

const VARS = {
  "--stage-bar": "calc(3.75rem + env(safe-area-inset-top))",
  "--stage-dim": "color-mix(in oklab, var(--background), black 45%)",
} as CSSProperties

/** The whole screen, dark in either theme and near-black: a stage is darker than a room at night. */
export function StageFrame(props: ComponentProps<"div">) {
  return (
    <div
      data-slot="stage"
      style={VARS}
      className="dark @container fixed inset-0 flex flex-col overflow-hidden bg-(--stage-dim) text-foreground"
      {...props}
    />
  )
}
