import {
  useDeleteSongMutation,
  useRestoreSongMutation,
} from "@/app/api/endpoints/songs"
import type { SongDto } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

/**
 * Deletes a song and offers to bring it back with its parts, likes and keys. `fromSetlist`: it comes back as an idea,
 * out of sight of whoever undoes it, so a message says where it is.
 */
export function useDeleteSong(sid: string, { fromSetlist = false } = {}) {
  const t = useTexts("show")
  const [deleteSong, { isLoading }] = useDeleteSongMutation()
  const [restoreSong] = useRestoreSongMutation()

  const bringBack = async (song: SongDto, undoId: string) => {
    const named = { song: song.title }
    try {
      await restoreSong({ sid, songId: song.id, undoId }).unwrap()
      if (fromSetlist) notify.success(t.ideas.backInIdeas(named))
    } catch (error) {
      notify.failed(error, t.ideas.notBack(named), {
        retry: () => void bringBack(song, undoId),
      })
    }
  }

  /** Answers with whether it worked. */
  const remove = async (song: SongDto): Promise<boolean> => {
    const words = t.music.deleteSong
    const named = { song: song.title }
    try {
      const { undoId } = await deleteSong({ sid, songId: song.id }).unwrap()
      notify.undo(words.done(named), () => void bringBack(song, undoId))
      return true
    } catch (error) {
      notify.failed(error, words.failed(named), {
        retry: () => void remove(song),
      })
      return false
    }
  }
  return { remove, isDeleting: isLoading }
}
