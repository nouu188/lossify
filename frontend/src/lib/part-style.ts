import {
  Drum,
  Guitar,
  Mic,
  MicVocal,
  Music,
  Music2,
  Piano,
  Wind,
  type LucideIcon,
} from "lucide-react"

import { normalizeText } from "@/contracts/logic"

/** First match wins. English and Vietnamese words, without accents. */
const ICONS: [RegExp, LucideIcon][] = [
  [/rap/, MicVocal],
  [/vocal|voice|hat|sing|hoa am|choir/, Mic],
  [/bass|guitar|ghi ta|dan/, Guitar],
  [/key|piano|organ|synth/, Piano],
  [/drum|trong|cajon|perc/, Drum],
  [/violin|cello|viola|string/, Music2],
  [/flute|sax|horn|trumpet|ken|sao/, Wind],
]

/** Icon for an instrument or voice, from its name. */
export function partIcon(name: string): LucideIcon {
  const words = normalizeText(name)
  return ICONS.find(([pattern]) => pattern.test(words))?.[1] ?? Music
}
