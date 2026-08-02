import { useAppSelector } from "@/app/hooks"
import { SpacePageHeader } from "@/pages/spaces/space/components/space-page-header"
import { useSpaceId } from "@/pages/spaces/space/hooks/use-space-id"
import { FinalizedLineupActions } from "@/pages/spaces/space/finalized-songs/components/finalized-lineup-actions"
import { SpaceSongDetailSheet } from "@/pages/spaces/space/finalized-songs/components/space-song-detail-sheet"
import { SpaceSongsTable } from "@/pages/spaces/space/finalized-songs/components/space-songs-table"
import { useParams } from "react-router-dom"

export function FinalizedSongsPage() {
  const spaceId = useSpaceId()
  const { spaceSongId } = useParams()
  const isAdmin = useAppSelector((state) => state.session.role === "admin")

  return (
    <section className="min-w-0 space-y-4">
      <SpacePageHeader
        title="Finalized songs"
        actions={
          isAdmin ? <FinalizedLineupActions spaceId={spaceId} /> : undefined
        }
        description="The finalized show lineup. Everyone can review it; only show managers can change songs, assignments, concepts, and order. Drag a song onto another row or concept to reposition it."
      />
      <SpaceSongsTable spaceId={spaceId} />
      <SpaceSongDetailSheet spaceId={spaceId} spaceSongId={spaceSongId} />
    </section>
  )
}
