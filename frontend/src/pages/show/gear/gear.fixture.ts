import type {
  GearAnswer,
  GearBringerDto,
  GearDto,
  GearThingDto,
} from "@/contracts/api"
import { gearIsOpen } from "@/contracts/logic"

export const bringer = (
  memberId: string,
  answer: GearAnswer | null = null,
  setBy: GearBringerDto["setBy"] = null
): GearBringerDto => ({ memberId, answer, setBy })

/** An instrument of the setlist that nobody has decided about. */
export const aThing = (
  name: string,
  changes: Partial<GearThingDto> = {}
): GearThingDto => {
  const thing = {
    name,
    setlist: { songs: 2, together: null },
    isAdded: false,
    note: "",
    atVenue: false,
    wasAt: null,
    isHere: false,
    bringers: [],
    ...changes,
  }
  return { isOpen: gearIsOpen(thing), ...thing }
}

/** Something that an admin added. */
export const anAmp = (changes: Partial<GearThingDto> = {}) =>
  aThing("Ampli bass", { setlist: null, isAdded: true, ...changes })

export const aGear = (
  things: GearThingDto[],
  changes: Partial<GearDto> = {}
): GearDto => ({
  bringBy: null,
  dayChanged: false,
  things,
  off: [],
  ...changes,
})
