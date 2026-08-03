import { Plus } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { SpacePageHeader, useSpaceId } from "@/pages/spaces/space/shared"
import {
  AddSongPickDialog,
  SongPickingTable,
} from "@/pages/spaces/space/components/picking-songs/components"

export function PickingSongsPage() {
  const spaceId = useSpaceId()
  const [isAddSongOpen, setIsAddSongOpen] = useState(false)

  return (
    <section className="min-w-0 space-y-4">
      <SpacePageHeader
        title="Picking songs"
        actions={
          <Button
            type="button"
            size="sm"
            onClick={() => setIsAddSongOpen(true)}
          >
            <Plus data-icon="inline-start" />
            Add song
          </Button>
        }
        description="Review the proposed song pool in the same show-sheet format as the finalized lineup. Managers can plan roles and assignments before promotion."
      />
      <SongPickingTable spaceId={spaceId} />
      <AddSongPickDialog
        spaceId={spaceId}
        open={isAddSongOpen}
        onOpenChange={setIsAddSongOpen}
      />
    </section>
  )
}
