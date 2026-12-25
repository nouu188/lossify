import type { Day } from "@/texts/day"
import { count, day } from "@/texts/en/words"
import { say, unbroken, type Wrap } from "@/texts/say"

/**
 * Into a club: the invite link, the link for asking to join, an invitation by email, and the page for an account that is
 * in no club.
 */
export const invitations = {
  tab: "Invitation",
  /** These two lead into the name of the club, which follows as the title. `name`: null when nobody knows who asks. */
  invitedBy: (name: string | null) =>
    name === null ? "You're invited to join" : `${name} invites you to join`,
  alreadyIn: "You're already in",
  signedInAs: (email: string) => `Signed in as ${email}`,

  /** A link that leads nowhere. Nobody can tell which of the two kinds it was. */
  dead: {
    title: "This link no longer works",
    expired: "This invite link has expired",
    /** `name`: who sent it, null when nobody knows. */
    why: (name: string | null) =>
      name === null
        ? "Ask whoever sent or posted it."
        : `Ask ${name} for a new one.`,
    /** Both in one, when it expired while the page was open. */
    expiredMeanwhile: (name: string | null) =>
      `This invite link has expired. Ask ${name ?? "a club admin"} for a new one.`,
    goOn: "Go to Lossify",
  },
  notLoaded:
    "Couldn't open this invitation. Check your connection and try again.",

  /** The page of an invite link that works. */
  link: {
    open: "Open Lossify",
    join: "Join the club",
    /** A checkbox. `club`: one that only the reader is in. */
    deleteOwn: ({ club }: { club: string }) =>
      `Also delete ${club}. You're its only member and it has no shows. This can't be undone.`,
    ownNotDeleted: ({ club }: { club: string }) =>
      `Couldn't delete ${club}. Open it from your account menu and try again under Me.`,
    next: "What happens next",
    stepSignIn:
      "You sign in. The club sees your name and profile picture. Club admins also see your email.",
    stepParts: "You say what you sing or play.",
    stepShow:
      "A show admin adds you to a show. Your songs and rehearsals then appear on Home.",
  },
  joining: "Joining…",
  joinFailed: "Couldn't add you to the club. Try again.",

  /** The page of the link in a public post: whoever opens it asks, and a club admin answers. */
  ask: {
    tab: "Ask to join",
    /** Leads into the name of the club, like `waiting`. */
    intro: "Ask to join",
    send: "Ask to join",
    lead: "The club uses Lossify to plan songs and rehearsals. Sign in with Google and ask to join. The club will answer.",
    partsHint: "Choose everything you sing or play. You can leave this empty.",
    noteLabel: "So the club recognises you (optional)",
    noteExample: "Your name on Facebook, class or year",
    data: ({ link }: { link: Wrap }) =>
      say`Club admins see your name, profile picture, email and what you enter here. A request that isn't accepted is deleted after about 30 days. ${link("Privacy")}`,
    sending: "Sending…",
    failed: "Couldn't send your request. Try again.",
    waiting: "Waiting for the club's answer",
    waitingWhy:
      "Lossify doesn't send emails. Open this link in your browser again to see the answer.",
    /** Under Me, for somebody who is in another club already. */
    waitingOnMe:
      "Lossify doesn't send emails. Once a club accepts, you'll find it in your account menu.",
    withdraw: "Withdraw request",
    /** Read out where several clubs stand in a list. */
    withdrawFrom: ({ club }: { club: string }) => `Withdraw request to ${club}`,
    withdrawing: "Withdrawing…",
    withdrawn: "Request withdrawn",
    withdrawFailed: "Couldn't withdraw your request. Try again.",
    declined: ({ day: d }: { day: Day }) =>
      `The club isn't taking your request at the moment. If that's a mistake, message whoever posted the link. You can ask again from ${unbroken(day(d))}.`,
    closed: "The club isn't taking new requests right now.",
    closedSignIn: "Already asked? Sign in to see the answer.",
  },

  /** Yes or no to an invitation by email. */
  answer: {
    join: "Join",
    joinClub: ({ club }: { club: string }) => `Join ${club}`,
    decline: "Decline",
    declineClub: ({ club }: { club: string }) =>
      `Decline the invitation to ${club}`,
    joined: ({ club }: { club: string }) => `You're in ${club}`,
    /** Under it, for someone who was in a club already. */
    switchHint: "To switch clubs, open your account menu.",
    declineTitle: ({ club }: { club: string }) =>
      `Decline the invitation to ${club}?`,
    declineWhy:
      "You'll be removed from the club's list. Lossify doesn't notify the club. If you change your mind, ask them to invite you again.",
    declineConfirm: "Decline",
    keep: "Keep the invitation",
    declined: ({ club }: { club: string }) =>
      `You declined the invitation to ${club}`,
    declineFailed: "Couldn't decline the invitation. Try again.",
  },
  /** Under the name of a club. */
  invitedYou: ({ name }: { name: string }) => `${name} invited you`,
  /** On Home and Me. */
  others: (clubs: number) =>
    clubs === 1
      ? "Another club invites you"
      : `${count(clubs, "other club", "other clubs")} invite you`,
  othersWhy:
    "You can be in several clubs. A club sees your name and profile picture once you join it. Its club admins also see your email.",

  /** The page for an account that is in no club. */
  noClub: {
    tab: "No club yet",
    title: "This account isn't in a club yet",
    several: (clubs: number) => `You're invited to ${count(clubs, "club")}`,
    /** They have asked more than one club to join. */
    waitingFor: (clubs: number) => `${count(clubs, "club")} have your request`,
    waitingWhy:
      "Lossify doesn't send emails. Open this page again to see the answer.",
    /** `clubs`: how many invite the reader. */
    whoSees: (clubs: number) =>
      `${clubs === 1 ? "The club" : "A club"} sees your name and profile picture once you join. Club admins also see your email.`,
    withLink: "I have an invite link",
    withLinkToo: "Join with an invite link",
    withLinkWhy: "Open the link from your club admin, or paste it here.",
    linkLabel: "Invite link",
    /** `host`: "lossify.club" */
    linkWrong: ({ host }: { host: string }) =>
      `Paste the whole link. It looks like ${host}/join/…`,
    newClub: "My club isn't on Lossify yet",
    newClubWhy: "Give it a name, invite people and plan your first show.",
    /** `invited`: a club has added this very address. */
    account: ({ email, invited }: { email: string; invited: boolean }) =>
      invited
        ? `Signed in as ${email}.`
        : `Signed in as ${email}. If your club added you by email, sign in with that address.`,
    otherAccount: "Use a different account",
    signingOut: "Signing out…",
  },
}
