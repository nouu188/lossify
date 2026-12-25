import type { Language } from "@/contracts/language"
import type { AiTexts } from "@/texts/en/ai"
import type { ClubTexts } from "@/texts/en/club"
import type { CoreTexts } from "@/texts/en/core"
import type { PicturesTexts } from "@/texts/en/pictures"
import type { ShowTexts } from "@/texts/en/show"

/**
 * What is loaded together. `core`: everything a visitor or a member can see first, and the words of all pages. The rest
 * comes with its pages: `show` (shows, songs, rehearsals), `pictures` (those of a show, also beside a song), `club` (for
 * whoever runs it), `ai` (the assistant).
 */
export interface OwnTexts {
  core: CoreTexts
  show: ShowTexts
  pictures: PicturesTexts
  club: ClubTexts
  ai: AiTexts
}
export type Pack = keyof OwnTexts
/** The texts of a pack always include those of all pages, so a component needs one `t`. */
export type TextsOf<P extends Pack> = CoreTexts & OwnTexts[P]

type Loaders = { [P in Pack]: () => Promise<{ default: OwnTexts[P] }> }

/** One small file for each language and pack. A pack that lacks a text in one language does not compile. */
export const PACKS: Record<Language, Loaders> = {
  vi: {
    core: () => import("@/texts/vi/core"),
    show: () => import("@/texts/vi/show"),
    pictures: () => import("@/texts/vi/pictures"),
    club: () => import("@/texts/vi/club"),
    ai: () => import("@/texts/vi/ai"),
  },
  en: {
    core: () => import("@/texts/en/core"),
    show: () => import("@/texts/en/show"),
    pictures: () => import("@/texts/en/pictures"),
    club: () => import("@/texts/en/club"),
    ai: () => import("@/texts/en/ai"),
  },
}

// An area may not have the name of one in core: it would hide it. This line stops compiling then.
type Doubled = keyof CoreTexts &
  keyof (ShowTexts & PicturesTexts & ClubTexts & AiTexts)
const noneDoubled: [Doubled] extends [never] ? true : Doubled = true
void noneDoubled
