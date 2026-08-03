import { Clock3 } from "lucide-react"

import { Badge } from "@/components/ui/badge"

export function ActivityHeader() {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold">Activity</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Share the times you can rehearse, then keep every song session in one
          schedule.
        </p>
      </div>
      <Badge variant="outline" className="gap-1.5">
        <Clock3 className="size-3.5" />
        Asia/Ho_Chi_Minh
      </Badge>
    </div>
  )
}
