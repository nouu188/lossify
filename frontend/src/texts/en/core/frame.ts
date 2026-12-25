/** What stands around every page: navigation, search, the account menu. The pages by name are in `common.pages`. */
export const frame = {
  skipToContent: "Skip to content",
  /** The mark at the top of a phone. */
  logo: "Lossify, home",
  /** Read out: the list of pages. */
  pages: "Main",
  sidebar: "Sidebar",
  collapseSidebar: "Collapse sidebar",
  expandSidebar: "Expand sidebar",
  /** Above the shows in the sidebar that are still ahead. */
  comingUp: "Coming up",

  /**
   * Opens the window of Lossify AI. `ai`: whether an AI answers in this club. Without one there are ready answers, and
   * the button should not promise more. undefined: not known yet.
   */
  ask: (_ai: boolean | undefined) => "Ask",

  yourAccount: "Your account",
  /** Begins with what is on the button. */
  accountOf: ({ name }: { name: string }) => `${name}, your account`,
  /** Above "Light" and "Dark". */
  look: "Appearance",

  search: {
    open: "Search",
    title: "Search Lossify",
    label: "Search people, shows, songs and pages",
    placeholder: "People, shows, songs",
    searching: "Searching…",
    nothing: ({ search }: { search: string }) => `Nothing matches “${search}”.`,
    nothingWhy:
      "Try a name, a show, or the title or artist of a song. Accents don't matter.",
    goTo: "Go to",
    /** A tab of the club. Someone who types "club" finds them all. */
    club: {
      overview: "Club overview",
      people: "Club people",
      charts: "Club charts",
      history: "Club history",
      settings: "Club settings",
    },
    songs: "Songs",
    actions: "Quick actions",
    freeTime: "Mark my free time",
    /** Leads to the button of the same name. */
    post: "Write a post",
    useLight: "Use the light theme",
    useDark: "Use the dark theme",
  },
}
