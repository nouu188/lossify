import { useId, useState } from "react"

import {
  useEditSortMutation,
  useStartSortMutation,
} from "@/app/api/endpoints/picture-sort"
import { CloseOnBack } from "@/components/shared/close-on-back"
import { PendingButton } from "@/components/shared/pending-button"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { PictureSortDto } from "@/contracts/api"
import { SORT } from "@/contracts/constants"
import { notify } from "@/lib/notify"
import { isBecause, problemMessage } from "@/lib/problem"
import { useTexts } from "@/texts"

/** With large text the words take two lines. */
const WRAPS = "h-auto min-h-10 shrink whitespace-normal"

/** Who may help and what they look for. The same for starting and for changing it later. */
export default function SortSheet({
  spaceId,
  albumId,
  sort,
  canRead,
  open,
  onOpenChange,
  onStarted,
  onAddPictures,
  finalFocus,
}: {
  spaceId: string
  /** It starts with this album. */
  albumId: string | null
  /** What there is already. null: it starts. */
  sort: PictureSortDto | null
  /** False: a folder, and this server cannot look into any. The sheet says what to do instead. */
  canRead: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  onStarted: () => void
  onAddPictures: () => void
  finalFocus: () => HTMLElement | null
}) {
  const t = useTexts("pictures")
  const words = t.sort.sheet
  const ids = useId()
  const [forClub, setForClub] = useState(sort?.forClub ?? true)
  const [hint, setHint] = useState(sort?.hint || words.hint)
  const [failure, setFailure] = useState<unknown>(null)
  const [start, { isLoading: isStarting }] = useStartSortMutation()
  const [edit, { isLoading: isSaving }] = useEditSortMutation()

  const close = () => onOpenChange(false)
  const submit = async () => {
    setFailure(null)
    // The app's own sentence is not stored, so that everybody reads it in their own language.
    const own = hint.trim() === words.hint ? "" : hint
    try {
      if (albumId) {
        await start({
          sid: spaceId,
          body: { albumId, forClub, hint: own },
        }).unwrap()
        onStarted()
      } else await edit({ sid: spaceId, body: { forClub, hint: own } }).unwrap()
      close()
    } catch (error) {
      const fallback = albumId ? words.notStarted : words.notSaved
      if (isBecause(error, "sort/exists", "sort/gone", "album/gone")) {
        // Another admin was faster: what they started is on the page now.
        if (isBecause(error, "sort/exists")) onStarted()
        notify.failed(error, fallback)
        return close()
      }
      if (!notify.refused(error, fallback)) setFailure(error)
    }
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t.sort.together}
      finalFocus={finalFocus}
      footer={
        <div className="dialog-buttons w-full">
          <Button type="button" variant="outline" onClick={close}>
            {canRead ? t.common.cancel : t.common.close}
          </Button>
          {canRead ? (
            <PendingButton
              pending={isStarting || isSaving}
              pendingLabel={t.common.saving}
              onClick={() => void submit()}
            >
              {albumId ? words.start : t.common.save}
            </PendingButton>
          ) : (
            <Button
              type="button"
              onClick={() => {
                close()
                onAddPictures()
              }}
            >
              {t.pictures.add}
            </Button>
          )}
        </div>
      }
    >
      {open && <CloseOnBack onBack={close} />}
      {canRead ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
          <p className="text-sm text-pretty">{words.how}</p>
          <div className="grid gap-2">
            <Label id={`${ids}-who`}>{words.who}</Label>
            <ToggleGroup
              aria-labelledby={`${ids}-who`}
              aria-describedby={`${ids}-means`}
              variant="segmented"
              spacing={1}
              value={[forClub ? "club" : "show"]}
              onValueChange={([who]) => who && setForClub(who === "club")}
            >
              <ToggleGroupItem value="club" className={WRAPS}>
                {words.club}
              </ToggleGroupItem>
              <ToggleGroupItem value="show" className={WRAPS}>
                {words.show}
              </ToggleGroupItem>
            </ToggleGroup>
            <p
              id={`${ids}-means`}
              className="text-sm text-pretty text-muted-foreground"
            >
              {forClub ? words.clubMeans : words.showMeans}
            </p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${ids}-hint`}>{words.what}</Label>
            <Textarea
              id={`${ids}-hint`}
              rows={2}
              value={hint}
              maxLength={SORT.hintMax}
              onChange={({ target }) =>
                // One line, also when somebody pastes several.
                setHint(target.value.replace(/\n/g, " "))
              }
            />
          </div>
          <p className="text-sm text-pretty text-muted-foreground">
            {words.privacy}
          </p>
          {failure !== null && (
            <p role="alert" className="text-sm text-destructive-text">
              {problemMessage(
                failure,
                albumId ? words.notStarted : words.notSaved
              )}
            </p>
          )}
        </div>
      ) : (
        <div className="grid gap-3 text-sm text-pretty">
          <p>{words.noKey}</p>
          <p>{words.noKeyHow}</p>
        </div>
      )}
    </ResponsiveDialog>
  )
}
