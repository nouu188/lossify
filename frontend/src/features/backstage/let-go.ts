import {
  flush,
  followed,
  keep,
  sendAtOnce,
  takeBack,
} from "@/features/backstage/queue"
import type { Print } from "@/pages/show/pictures/camera/taking"

export interface Whose {
  userId: string
  spaceId: string
}

/** Taken back while their files were still being made. */
const takenBack = new Set<string>()

/**
 * Somebody has seen the print and lets it go: into the queue first, then on its way. Answers with what this device could
 * neither hold nor send, or null.
 */
export async function letGo(print: Print, whose: Whose): Promise<Print | null> {
  const left: Print["pictures"] = []
  for (const one of print.pictures) followed.add(one.id)
  for (const one of print.pictures) {
    const files = await one.files
    if (takenBack.has(one.id)) continue
    const facts = {
      ...whose,
      id: one.id,
      note: print.note.trim(),
      takenAt: one.takenAt,
      isKept: print.isKept,
    }
    try {
      await keep(facts, files)
    } catch {
      const { is } = await sendAtOnce(facts, files)
      if (is === "later" && !takenBack.has(one.id)) left.push(one)
    }
  }
  // Without storage there is nothing to send from it either.
  await flush(whose.userId).catch(() => undefined)
  return left.length > 0 ? { ...print, pictures: left } : null
}

/** Undo. The server hears of every one of them, also of one that it has not seen yet. */
export async function takeBackPrint({ pictures }: Print, whose: Whose) {
  for (const { id } of pictures) takenBack.add(id)
  for (const { id } of pictures)
    await takeBack({ id, ...whose }).catch(() => undefined)
}
