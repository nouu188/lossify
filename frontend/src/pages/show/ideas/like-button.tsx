import { Heart } from "lucide-react"

import { useUpdateMySongMutation } from "@/app/api/endpoints/songs"
import { useSession } from "@/app/session/use-session"
import { Button } from "@/components/ui/button"
import type { SongDto } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { cn } from "@/lib/utils"
import { likesOf } from "@/pages/show/ideas/idea-order"
import { useTexts } from "@/texts"

/** "I'd love to play this." One tap on, one tap off. */
export function LikeButton({ song }: { song: SongDto }) {
  const t = useTexts("show")
  const { memberId } = useSession()
  const [updateMine] = useUpdateMySongMutation()
  const liked = song.takes.some(
    (take) => take.memberId === memberId && take.liked
  )
  const likes = likesOf(song)

  const toggle = async () => {
    if (!memberId) return
    try {
      await updateMine({
        sid: song.spaceId,
        songId: song.id,
        memberId,
        body: { liked: !liked },
      }).unwrap()
    } catch (error) {
      notify.failed(error, t.ideas.likeFailed, {
        retry: () => void toggle(),
      })
    }
  }

  return (
    <Button
      variant="ghost"
      aria-pressed={liked}
      aria-label={t.ideas.like({ song: song.title, likes })}
      className={cn(
        "min-w-16 gap-1.5 px-3 text-base",
        liked && "text-ink-text"
      )}
      onClick={() => void toggle()}
    >
      <Heart
        className={cn("size-5", liked && "fill-current")}
        aria-hidden="true"
      />
      {likes > 0 && likes}
    </Button>
  )
}
