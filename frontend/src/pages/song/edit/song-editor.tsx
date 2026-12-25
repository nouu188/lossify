import { useState } from "react"

import { useSession } from "@/app/session/use-session"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import type { SongDto, SpaceMemberDto } from "@/contracts/api"
import { useIsMobile } from "@/hooks/use-mobile"
import { SongForm } from "@/pages/song/edit/song-form"
import { useTexts } from "@/texts"

/** Everything about a song in one form, for show admins and for whoever suggested it. Closing with unsaved changes asks first. */
export function SongEditor({
  song,
  songs,
  members,
  canCast,
  realTempo,
  onClose,
}: {
  song: SongDto
  songs: SongDto[]
  members: SpaceMemberDto[]
  /** May also choose who plays what. */
  canCast: boolean
  /** The tempo of the song, from taps along with a recording that may play slowed down behind the form. */
  realTempo: (tapped: number) => number
  onClose: () => void
}) {
  const t = useTexts("show")
  const isMobile = useIsMobile()
  const { memberId, parts } = useSession()
  // The form keeps the version it was opened with; a newer one arrives through the conflict notice on save.
  const [opened] = useState(song)
  const [dirty, setDirty] = useState(false)
  const [asking, setAsking] = useState(false)
  const requestClose = () => (dirty ? setAsking(true) : onClose())

  const form = (
    <SongForm
      song={opened}
      members={members}
      songs={songs}
      canCast={canCast}
      clubParts={parts}
      meId={memberId}
      realTempo={realTempo}
      gone={!songs.some((s) => s.id === song.id)}
      onDirtyChange={setDirty}
      onSaved={onClose}
      onCancel={requestClose}
      askDiscard={asking}
      onKeepEditing={() => setAsking(false)}
      onDiscard={onClose}
    />
  )

  if (isMobile) {
    return (
      <Drawer open onOpenChange={(open) => !open && requestClose()}>
        <DrawerContent className="max-h-[94dvh]">
          <DrawerHeader className="text-left">
            <DrawerTitle>{t.songForm.heading}</DrawerTitle>
          </DrawerHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 tight:flex-none">
            {form}
          </div>
        </DrawerContent>
      </Drawer>
    )
  }
  return (
    <Dialog open onOpenChange={(open) => !open && requestClose()}>
      <DialogContent className="max-h-[92dvh] sm:max-w-2xl sm:pb-0">
        <DialogHeader>
          <DialogTitle>{t.songForm.heading}</DialogTitle>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  )
}
