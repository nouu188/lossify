import { useState } from "react"

import { useRenameAlbumMutation } from "@/app/api/endpoints/pictures"
import { PendingButton } from "@/components/shared/pending-button"
import { FieldError } from "@/components/states/field-error"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { PictureAlbumDto } from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import { notify } from "@/lib/notify"
import { problemMessage } from "@/lib/problem"
import { useTexts } from "@/texts"

/** In the place of the name. Left empty, the album goes by the name of its folder or by its day. */
export function RenameAlbum({
  spaceId,
  album,
  onDone,
}: {
  spaceId: string
  album: PictureAlbumDto
  onDone: () => void
}) {
  const t = useTexts("pictures")
  const words = t.pictures.album
  const [name, setName] = useState(album.name ?? "")
  const [failure, setFailure] = useState<string>()
  const [rename, { isLoading }] = useRenameAlbumMutation()
  const errorId = `rename-${album.id}-error`

  const submit = async () => {
    setFailure(undefined)
    try {
      if (name.trim() !== (album.name ?? ""))
        await rename({
          sid: spaceId,
          albumId: album.id,
          body: { name },
        }).unwrap()
      onDone()
    } catch (error) {
      if (notify.refused(error, words.notRenamed)) return onDone()
      setFailure(problemMessage(error, words.notRenamed))
    }
  }

  return (
    <form
      className="flex min-w-0 flex-1 flex-wrap items-start gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <div className="min-w-40 flex-1 sm:max-w-sm">
        <Input
          autoFocus
          aria-label={words.name}
          value={name}
          maxLength={LIMITS.nameMax}
          aria-invalid={failure ? true : undefined}
          aria-describedby={failure ? errorId : undefined}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return
            event.stopPropagation()
            onDone()
          }}
        />
        <FieldError id={errorId} message={failure} />
      </div>
      <PendingButton type="submit" pending={isLoading}>
        {t.common.rename}
      </PendingButton>
      <Button type="button" variant="ghost" onClick={onDone}>
        {t.common.cancel}
      </Button>
    </form>
  )
}
