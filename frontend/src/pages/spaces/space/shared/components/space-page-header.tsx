import type { ReactNode } from "react"

export function SpacePageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description: ReactNode
  actions?: ReactNode
}) {
  return (
    <div>
      <div className="flex justify-between flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {actions}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    </div>
  )
}
