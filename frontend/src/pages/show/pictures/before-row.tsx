import { useRef } from "react"

import { InkScope } from "@/components/shared/ink-scope"
import type { BackstageDto } from "@/contracts/api"
import { Pile } from "@/features/backstage/pile"
import type { BackstagePicture } from "@/features/backstage/use-backstage"
import { useRun } from "@/features/backstage/use-run"
import { useTexts } from "@/texts"

/** For admins: what the last show at the same place has kept, the stage above all. */
export function BeforeRow({
  spaceId,
  before,
  pictures,
}: {
  spaceId: string
  before: NonNullable<BackstageDto["before"]>
  pictures: BackstagePicture[]
}) {
  const t = useTexts("pictures")
  const words = t.backstageAlbum
  const row = useRef<HTMLButtonElement>(null)
  const run = useRun(() => row.current)
  return (
    <InkScope ink={before.cover.ink}>
      <button
        ref={row}
        type="button"
        onClick={() =>
          run.open({
            spaceId,
            kind: "before",
            ids: pictures.map(({ id }) => id),
          })
        }
        className="group/pile flex min-h-16 w-full items-center gap-3 rounded-lg text-left"
      >
        <Pile pictures={pictures.map(({ small }) => small)} />
        <span className="grid min-w-0">
          <span className="font-semibold group-hover/pile:underline group-hover/pile:underline-offset-4">
            {words.before}
          </span>
          <span className="text-sm wrap-anywhere text-muted-foreground">
            {words.beforeOf({
              show: before.show,
              pictures: t.backstage.count(pictures.length),
            })}
          </span>
        </span>
      </button>
      {run.full}
    </InkScope>
  )
}
