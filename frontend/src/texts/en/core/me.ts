/** The page about the reader. */
export const me = {
  /** Under the title. */
  roleIn: ({
    name,
    club,
    isAdmin,
  }: {
    name: string
    club: string
    isAdmin: boolean
  }) => `${name}, ${isAdmin ? "club admin" : "member"} of ${club}`,
  /** The links to the sections. */
  onThisPage: "On this page",

  freeTimeWhy: "Show admins see this when they plan rehearsals.",
  parts: "My parts",
  partsWhy:
    "Everything you sing or play. Show admins see this when they choose who plays. Changes are saved as you make them.",
  partsFailed: "Couldn't save your parts.",
  /** `by`: a name, or `shared.formerMember`. */
  partsBy: ({ by }: { by: string }) =>
    `Chosen by ${by}. Change it if it's wrong.`,
  partsRight: "That's right",
  look: "Appearance",

  calendar: {
    title: "Calendar",
    why: "Your rehearsals and shows in the calendar you already use.",
    /** Stands in `shared.state.notLoaded`. */
    what: "your calendar link",
    connect: "Connect my calendar",
    connecting: "Creating your link…",
    connectFailed: "Couldn't create your calendar link.",
    apple: "iPhone, Mac or Outlook",
    appleAdd: "Add to my calendar",
    appleHow: "Your calendar app opens. Choose “Subscribe”.",
    google: "Google Calendar",
    googleOpen:
      "On a computer, open Google Calendar. Next to “Other calendars”, choose + and then “From URL”.",
    googlePaste:
      "Paste the link and choose “Add calendar”. It then shows on your phone too.",
    note: "Calendar apps can take up to a day to show a change. Anyone with this link can see when and where you rehearse and perform, the notes, the songs and what you bring, so don't share it.",
    renew: "New link",
    renewTitle: "Create a new link?",
    renewWhy:
      "The old link will stop working everywhere, so you'll have to add the new one to your calendar.",
    renewed: "New link created",
    renewedHint: "Add it to your calendar. The old one no longer works.",
    turnOff: "Turn off",
    turnOffTitle: "Turn off your calendar link?",
    turnOffWhy:
      "Your rehearsals will disappear from every calendar that uses it. You can create a new link later.",
    turnedOff: "Calendar link turned off",
    keep: "Keep this link",
    changeFailed: "Couldn't change your calendar link.",
  },

  account: {
    title: "Account",
    loggingOut: "Signing out…",
    everywhere: "Sign out on all devices",
    everywhereWhen:
      "If you've lost your phone or used a shared computer, sign out on all devices.",
    everywhereTitle: "Sign out on all devices?",
    everywhereWhy:
      "You'll have to sign in again on every phone and computer, including this one.",
    stayLoggedIn: "Stay signed in",
    /** What stays of someone. The numbers are the ones the server cleans up by. */
    whatStays:
      "After you leave, the club's history keeps your name for up to a year. If you're not in any club, your account is deleted 30 days after you left the last one or last signed in, whichever is later. Your name is then removed from the history too. Other people's chats with Lossify AI can mention you for 30 days after their last message, and a reported answer for 180 days.",
    pictures:
      "Albums in your shows are on Google Drive. Your browser loads them from Google, Lossify only keeps the links. Backstage pictures are on Lossify's server. Only the people in the show and club admins can see them, and they're deleted 30 days after the show, except the ones that are kept.",
  },

  leave: {
    /** `club`: its name, for someone who is in more than one. */
    button: ({ club }: { club: string | null }) =>
      `Leave ${club ?? "the club"}`,
    title: ({ club }: { club: string }) => `Leave ${club}?`,
    why: "You'll leave every show in this club, and your parts, answers and free time will be deleted. The backstage pictures you took are deleted too, except the ones that are kept. You can join again with the club's invite link while it works.",
    confirm: "Leave the club",
    done: ({ club }: { club: string }) => `You left ${club}`,
    failed: "Couldn't leave the club. Try again.",

    onlyAdmin: ({ club }: { club: string }) =>
      `You're the only club admin of ${club}`,
    onlyAdminWhy:
      "Make someone else a club admin before you leave. To delete the club instead, remove everyone else first. Only the last person can delete it.",
    chooseAdmin: "Choose a club admin",
  },
  /** For the last person in a club. */
  deleteClub: {
    button: ({ club }: { club: string | null }) =>
      `Delete ${club ?? "the club"}`,
    title: ({ club }: { club: string }) => `Delete ${club}?`,
    /** `invited`: someone has an invitation that is still open. */
    why: ({ invited }: { invited: boolean }) =>
      `You're the only member. This deletes the club with all its shows, songs and rehearsals. ${invited ? "Open invitations stop working. " : ""}This can't be undone.`,
    confirm: "Delete the club",
    keep: "Keep the club",
    done: ({ club }: { club: string }) => `Deleted ${club}`,
    failed: "Couldn't delete the club. Try again.",
  },
}
