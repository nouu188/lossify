import { all, count } from "@/texts/en/words"

/** What is the same for everyone in the club. The part about Lossify AI is in ai/. */
export const settings = {
  what: "the club's settings",

  nameAndTime: "Name and time zone",
  name: "Club name",
  /** `zone`: "Vietnam time, GMT+7" */
  timeZone: ({ zone }: { zone: string }) =>
    `${zone}. All dates and times in the club use this time zone, so it can't be changed.`,
  rename: {
    title: "Rename the club",
    text: "Members and anyone who opens the invite link can see this name.",
    save: "Save name",
    missing: "Enter a club name",
    tooLong: ({ max }: { max: number }) =>
      `The club name can be up to ${max} characters`,
    done: "Renamed the club",
    failed: "Couldn't rename the club. Try again.",
  },

  /** What people can sing and play here. */
  parts: {
    title: "Parts",
    text: "Members choose what they sing or play from this list, and songs use it for their parts. Other pages show the parts in the same order.",
    /** How many say they can do it. */
    players: (n: number) =>
      n === 0 ? "Nobody yet" : count(n, "person", "people"),
    add: "Add part",
    /** At the end of a row's menu. */
    remove: "Remove from the list",
    new: "New part",
    examples: "Saxophone, flute, beatbox",
    failed: "Couldn't save the parts.",
    removed: ({ part }: { part: string }) => `Removed ${part} from the parts`,

    /** The handle and the menu of a row, read out. */
    drag: ({ part }: { part: string }) => `Move ${part}`,
    change: ({ part }: { part: string }) => `Change ${part}`,
    moveUp: "Move up",
    moveDown: "Move down",
    newName: ({ part }: { part: string }) => `New name for ${part}`,
    renameText: ({ part }: { part: string }) =>
      `People who chose ${part} and songs that use it keep the old name.`,
    saveName: "Save name",

    /**
     * The button that gives the first parts of the club the names of this language, whatever the reader finds there.
     * `from`: "Hát chính", `to`: "Vocals".
     */
    names: {
      use: "Use English names",
      text: ({ names }: { names: { from: string; to: string }[] }) =>
        `This changes the names for the whole club, on people and songs too: ${all(names.map((n) => `${n.from} becomes ${n.to}`))}. Other names stay the same.`,
      /** The club uses the new name already. */
      joining: ({ names }: { names: { to: string }[] }) =>
        `${all(names.map((n) => n.to))} ${names.length === 1 ? "is" : "are"} already in use, so ${names.length === 1 ? "the two parts become one" : "each pair becomes one part"}. This can't be undone.`,
      done: "Now using English names",
      failed: "Couldn't change the names.",
    },

    /** Why a name can't join the list. */
    missing: "Enter a part name.",
    tooLong: ({ max }: { max: number }) =>
      `A part name can be up to ${max} characters.`,
    twice: ({ part }: { part: string }) => `${part} is already in the list.`,
    full: ({ max }: { max: number }) =>
      `A club can have up to ${max} parts. Remove one before you add another.`,

    /** Only read out. */
    added: ({ part }: { part: string }) => `Added ${part}`,
    moved: ({
      part,
      place,
      all,
    }: {
      part: string
      place: number
      all: number
    }) => `${part} is now number ${place} of ${all}`,
    howToDrag:
      "Press space to pick up the part, the arrow keys to move it, space again to drop it, Escape to cancel.",
    pickedUp: ({ part }: { part: string }) => `Picked up ${part}`,
    over: ({ part, place }: { part: string; place: number }) =>
      `${part}, number ${place}`,
    putBack: ({ part }: { part: string }) => `${part} is back where it was`,
  },

  /** The switch that lets whoever runs a show bring people into the club. */
  inviting: {
    title: "Inviting people",
    label: "Show admins can invite people",
    text: "Show admins can share the invite link and add people by email until their show is over. Only club admins can turn the link on or off, replace it or remove people.",
    on: "Show admins can now invite people",
    off: "Show admins can't invite people any more",
    /** While the link still works. */
    offMore:
      "They may still have the invite link. Replace it if the old one should stop working.",
    seeLink: "See the invite link",
  },

  /** Who may add the pictures that are taken in Lossify itself. */
  backstage: {
    title: "Backstage pictures",
    label: "Everyone in a show can add pictures",
    text: "When this is off, only show admins and club admins can add them. Pictures already there stay.",
    on: "Everyone in a show can now add pictures",
    off: "Only admins can add pictures now",
  },
}
