import { say, type Wrap } from "@/texts/say"

/** Starting a club. */
export const start = {
  /** The page, the title and the button that leads there. */
  title: "Start a club",
  lead: "Give it a name. Then invite people and plan your first show.",
  name: "Club name",
  zoneHint:
    "All shows and rehearsals use this time zone. It can't be changed later.",
  submit: "Start the club",
  starting: "Starting…",
  /** Under the button. `days`: how long a club lives that nobody uses. */
  hint: ({ email, days }: { email: string; days: number }) =>
    `You'll be the club admin, signed in as ${email}. If you're the only member, there's no show and you don't sign in for ${days} days, the club is deleted.`,
  done: ({ club }: { club: string }) => `${club} is ready`,
  failed: "Couldn't start the club. Try again.",
  notReached: "Check your connection and try again.",

  /** For someone who is in a club. */
  openClub: "Open your club",
  /** `clubs`: how many they are in. */
  leaveFirst: ({ clubs, link }: { clubs: number; link: Wrap }) =>
    say`To start a club of your own, ${link(clubs > 1 ? "leave your clubs first" : "leave this one first")}.`,

  /** The server takes no new clubs. */
  closed: {
    title: "You can't start a club here",
    lead: "This server isn't taking new clubs. If your club is already here, open the invite link from your club admin. If not, ask the person who runs the server.",
    haveLink: "I have an invite link",
    toSignIn: "Go to sign-in",
  },

  /** The list of time zones. */
  zones: {
    search: "Search for a city or country",
    none: ({ search }: { search: string }) =>
      `No place matches “${search}”. Try the country or its largest city.`,
    sameTime: "Places with the same time now",
  },
}
