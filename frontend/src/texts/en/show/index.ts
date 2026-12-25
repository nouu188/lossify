import { gear } from "@/texts/en/show/gear"
import { ideas } from "@/texts/en/show/ideas"
import { lineup } from "@/texts/en/show/lineup"
import { people } from "@/texts/en/show/people"
import { planner } from "@/texts/en/show/planner"
import { polls } from "@/texts/en/show/polls"
import { practice } from "@/texts/en/show/practice"
import { rehearsals } from "@/texts/en/show/rehearsals"
import { setlist } from "@/texts/en/show/setlist"
import { show } from "@/texts/en/show/show"
import { song } from "@/texts/en/show/song"
import { songForm } from "@/texts/en/show/song-form"
import { stage } from "@/texts/en/show/stage"

const texts = {
  setlist,
  stage,
  show,
  ideas,
  song,
  songForm,
  people,
  lineup,
  rehearsals,
  planner,
  polls,
  practice,
  gear,
}

export type ShowTexts = typeof texts
export default texts
