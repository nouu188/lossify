import { Navigate, useParams } from "react-router-dom"

/** Links to a song from before songs had their own page. */
export function SongRedirect() {
  const { spaceId, songId } = useParams()
  return <Navigate to={`/app/shows/${spaceId}/songs/${songId}`} replace />
}
