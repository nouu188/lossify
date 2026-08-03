import { useAppSelector } from "@/app/hooks"
import { SpacePageHeader, useSpaceId } from "@/pages/spaces/space/shared"
import {
  FinalizedLineupActions,
  SpaceSongDetailDialog,
  SpaceSongsTable,
} from "@/pages/spaces/space/components/finalized-songs/components"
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
      <SpaceSongDetailDialog spaceId={spaceId} spaceSongId={spaceSongId} />
    </section>
  )
}
