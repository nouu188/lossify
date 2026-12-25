import { useRef } from "react"

import { useSession } from "@/app/session/use-session"
import { PartsPicker } from "@/components/shared/parts-picker"
import { Button } from "@/components/ui/button"
import { writerName } from "@/lib/names"
import { notify } from "@/lib/notify"
import { useSaveMyParts } from "@/pages/me/use-save-my-parts"
import { useFocusAfterRemoval } from "@/hooks/use-focus-after-removal"
import { textsNow, useTexts } from "@/texts"

/** What the caller sings or plays. Somebody else may have filled it in: then it says who, until they agree or change it. */
export function MyParts() {
  const t = useTexts()
  const { membership, parts } = useSession()
  const save = useSaveMyParts()
  const box = useRef<HTMLDivElement>(null)
  useFocusAfterRemoval(membership?.partsBy ? 1 : 0, box)
  if (!membership) return null
  const { capabilities, partsBy } = membership

  const agree = async () => {
    try {
      await save(capabilities)
    } catch (error) {
      notify.failed(error, textsNow().me.partsFailed, {
        retry: () => void agree(),
      })
    }
  }
  return (
    <div ref={box} tabIndex={-1} className="outline-none">
      {partsBy && (
        <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="font-medium">
            {t.me.partsBy({ by: writerName(t, partsBy) })}
          </p>
          {/* Not an outline: that is what a part looks like. */}
          <Button variant="secondary" size="sm" onClick={() => void agree()}>
            {t.me.partsRight}
          </Button>
        </div>
      )}
      <PartsPicker
        parts={parts}
        value={capabilities}
        label={t.me.parts}
        failed={t.me.partsFailed}
        onSave={save}
      />
    </div>
  )
}
