import type { ReactNode } from "react"

import type { Day } from "@/texts/day"
import { count, day, either, first } from "@/texts/en/words"
import { say, type Wrap } from "@/texts/say"

const persons = (n: number) => count(n, "person", "people")
const invitations = (n: number) => count(n, "invitation")
const foldedAway = (n: number) =>
  n > 0 && `${n} of them ${n === 1 ? "isn't" : "aren't"} shown yet.`

/** Addresses that were left out. Either list may be empty. */
interface Skipped {
  members: string[]
  invited: string[]
}
const skipped = ({ members, invited }: Skipped) =>
  [
    members.length > 0 && `Already in the club: ${first(members, 3)}.`,
    invited.length > 0 && `Already invited: ${first(invited, 3)}.`,
  ]
    .filter(Boolean)
    .join(" ")

/** Who is in the club, and how new people get in. */
export const people = {
  /** Stands above the list until it is there. */
  title: "Members",
  what: "the members",
  whatInvite: "the invite link",

  /** The list, and what is done with several people at once. */
  list: {
    /** `shown`: how many of all `joined` a search or a filter leaves. `invited`: who has not joined yet. */
    title: ({
      shown,
      joined,
      invited,
    }: {
      shown: number
      joined: number
      invited: number
    }): ReactNode =>
      [
        shown > 0 && shown < joined
          ? `${shown} of ${count(joined, "member")}`
          : count(joined, "member"),
        invited > 0 && `${invited} invited`,
      ]
        .filter(Boolean)
        .join(", "),
    search: "Search by name or part",
    /** Only club admins see addresses. */
    searchEmails: "Search by name, email or part",
    showOnly: "Show only",
    showAll: (n: number) => `Show all ${count(n, "member")}`,
    /** Read out after a search or a filter. */
    found: (n: number) => `${persons(n)} found`,
    noMatch: ({ search }: { search: string }) =>
      `Nobody in the club matches “${search}”.`,
    /** While a filter is on. */
    noMatchHere: ({ search }: { search: string }) =>
      `Nobody in this list matches “${search}”.`,

    pickSeveral: "Choose several",
    pickAll: (n: number) => (n === 1 ? "Choose 1 person" : `Choose all ${n}`),
    pickNobody: "Clear all",
    stopPicking: "Stop choosing",
    picked: (n: number) =>
      n === 0 ? "Nobody chosen yet" : `${persons(n)} chosen`,
    addToShow: "Add to a show",

    /** People who were added by email. */
    invited: "Invited, not joined yet",
    invitedText:
      "You can already add them to shows. Lossify doesn't send emails. Ask them to sign in with the email address shown here and choose “Join”.",
    /** For whoever sees no addresses. */
    invitedTextNoEmails:
      "You can already add them to shows. Lossify doesn't send emails. Ask them to sign in with the email address that was invited and choose “Join”.",
  },

  /** The filters. `chip`: its name. `nobody`: what the list says when nobody is left in it. */
  only: {
    noShow: {
      chip: "Not in a show",
      nobody: "Everyone is in an upcoming show.",
    },
    /** For someone who runs a single show. */
    notInShow: {
      chip: ({ show }: { show: string }) => `Not in ${show}`,
      nobody: ({ show }: { show: string }) => `Everyone is in ${show}.`,
    },
    /** For someone who runs several. */
    notInYours: {
      chip: "Not in your shows",
      nobody: "Everyone is in one of your shows.",
    },
    noSong: {
      chip: "No song yet",
      nobody: "Everyone has a song.",
      nobodyInYours: "Everyone in your shows has a song.",
    },
    noParts: {
      chip: "No parts chosen",
      nobody: "Everyone has said what they sing or play.",
    },
    invited: {
      chip: "Not joined yet",
      nobody: "Everyone who was invited has joined.",
    },
  },

  /** One person. */
  person: {
    /** Behind the reader's own name. */
    you: "you",
    clubAdmin: "Club admin",
    /** Has not said what they sing or play. */
    noParts: "No parts chosen yet",
    /** `invitedBy`: null when it was the reader. `noShow`: nothing coming up includes them. Both may be missing. */
    note: ({
      invitedBy,
      shows,
      noShow,
    }: {
      invitedBy: string | null
      shows: string[]
      noShow: boolean
    }) =>
      [
        invitedBy && `Invited by ${invitedBy}`,
        shows.length > 0 && `In ${first(shows, 2)}`,
        noShow && "Not in a show yet",
      ]
        .filter(Boolean)
        .join(". "),
    /** `wide` takes the words that a phone has no room for. */
    addToShow: ({ wide }: { wide: Wrap }) => say`Add${wide(" to a show")}`,
    addToShowSpoken: ({ name }: { name: string }) => `Add to a show: ${name}`,
    copyEmail: "Copy email",
  },
  /** Club admins make and unmake others. */
  role: {
    give: "Make club admin",
    take: "Remove as club admin",
    given: ({ name }: { name: string }) => `${name} is now a club admin`,
    givenMore:
      "They can create shows, invite people and change the club's settings.",
    taken: ({ name }: { name: string }) =>
      `${name} isn't a club admin any more`,
    failed: "Couldn't change the role. Try again.",
  },
  /** Takes someone out of the club. They lose everything they entered. */
  remove: {
    button: "Remove from the club",
    question: ({ name }: { name: string }) => `Remove ${name} from the club?`,
    /** `linkWorks`: there is an invite link, and it is turned off with this. */
    text: ({ name, linkWorks }: { name: string; linkWorks: boolean }) =>
      `${name} will be removed from every show, and their parts, answers and free time will be deleted. The backstage pictures ${name} took are deleted too, except the ones that are kept.${linkWorks ? " The invite link will be turned off, so it can't be used to rejoin." : ""} This can't be undone.`,
    /** A checkbox. `n`: people they have invited who have not joined yet. */
    withInvitations: ({ name, n }: { name: string; n: number }) =>
      `Also withdraw ${n === 1 ? "the open invitation" : `the ${n} open invitations`} from ${name}`,
    withInvitationsWhy: (n: number): string =>
      n === 1
        ? "Otherwise this person can still join as a member."
        : "Otherwise these people can still join as members.",
    keep: "Keep in the club",
    done: ({ name }: { name: string }) => `Removed ${name} from the club`,
    /** `withdrawn`: how many of their invitations went with them. Empty when there is nothing to add. */
    doneMore: ({
      withdrawn,
      linkOff,
    }: {
      withdrawn: number
      linkOff: boolean
    }) =>
      [
        withdrawn > 0 && `Withdrew ${invitations(withdrawn)}.`,
        linkOff &&
          "The invite link is now off. You can create a new one on this page.",
      ]
        .filter(Boolean)
        .join(" "),
    failed: "Couldn't remove them. Try again.",
  },
  /** The same for an address without an account in the club yet. `name` is that address. */
  uninvite: {
    button: "Withdraw invitation",
    question: ({ name }: { name: string }) =>
      `Withdraw the invitation to ${name}?`,
    text: ({ name }: { name: string }) =>
      `${name} won't be asked to join when they sign in, and will be removed from the shows they were added to.`,
    keep: "Keep invitation",
    done: ({ name }: { name: string }) => `Withdrew the invitation to ${name}`,
    failed: "Couldn't withdraw the invitation. Try again.",
  },
  /** The same for several addresses at once. */
  takeBack: {
    button: (n: number) => `Withdraw ${invitations(n)}`,
    question: (n: number) => `Withdraw ${invitations(n)}?`,
    text: (n: number) =>
      `${n === 1 ? "This person" : "These people"} won't be asked to join when they sign in, and will be removed from the shows they were added to.`,
    keep: (n: number): string =>
      n === 1 ? "Keep invitation" : "Keep invitations",
    /** `n` is 0 when someone else was faster. */
    done: (n: number) =>
      n === 0
        ? "No invitations left to withdraw"
        : `Withdrew ${invitations(n)}`,
    failed: "Couldn't withdraw the invitations. Try again.",
  },

  /** The sheet with the shows to add people to. */
  addToShow: {
    title: ({ name }: { name: string }) => `Add ${name} to a show`,
    titleMany: (n: number) => `Add ${persons(n)} to a show`,
    text: "Choose a show. You can remove people again on its People tab.",
    noneAhead: "There are no upcoming shows to add them to.",
    alreadyIn: "Already in this show",
    allAlreadyIn: "All of them are already in this show",
    /** `already`: how many of those who were chosen are in it. */
    show: ({
      date,
      members,
      already,
    }: {
      date: Day
      members: number
      already: number
    }) =>
      `${day(date)}, ${persons(members)}${already > 0 ? `, ${already} of them already in it` : ""}`,
  },

  /** The poster with the invite link. */
  invite: {
    /** `canPost`: the button for a public post stands under it. */
    works: ({ until, canPost }: { until: Day; canPost: boolean }) =>
      canPost
        ? `Send this link to the group chat. Whoever opens it and signs in is in the club, until ${day(until)}. For a public post, choose “Write a post”.`
        : `Send this link to the group chat, not in public. Whoever opens it and signs in is in the club, until ${day(until)}.`,
    expired:
      "The invite link has expired. Create a new one and share it in your group chat.",
    off: "The invite link is off. Create one and share it in your group chat so new people can join.",
    renewAndCopy: "Create and copy a new link",
    turnOnAndCopy: "Create and copy a link",
    /** The menu with the next two, read out. */
    change: "Replace or turn off the invite link",
    renew: {
      button: "New link",
      question: "Create a new invite link?",
      text: "The old link will stop working everywhere you've shared it. People already in the club stay.",
      confirm: "Create new link",
      keep: "Keep this link",
      done: "Created a new invite link",
      failed: "Couldn't create a new invite link. The old one still works.",
    },
    turnOff: {
      button: "Turn off link",
      question: "Turn off the invite link?",
      text: "The link will stop working. You can create a new one at any time. People already in the club stay.",
      confirm: "Turn off link",
      keep: "Keep this link",
      done: "Turned off the invite link",
      failed: "Couldn't turn off the invite link. It still works.",
    },
    /** For whoever may invite, but cannot turn the link on. */
    askToTurnOn: ({ admins }: { admins: string[] }) =>
      `The invite link is off. ${either(admins)} can turn it on.`,
    /** For whoever may not invite. */
    askForLink: ({ admins }: { admins: string[] }) =>
      `Is someone missing? New people join with the club's invite link. ${either(admins)} can send it to them.`,
  },

  /** The sheet with a text for a public post, and the link in it. */
  post: {
    open: "Write a post",
    lead: "People who open the link in this post only send a request. They're in once you accept it on this page.",
    text: "Post",
    /** There is no link yet, or it is off. */
    off: "Copying the post turns on the link for asking to join and adds it as the last line.",
    comments:
      "Lossify can't read comments, so people who comment still have to use the link. If you post as the club's Facebook page, Meta Business Suite can message the link to people who comment.",
    copy: "Copy post",
    copied: "Post copied",
    failed: "Couldn't get the link. Try again.",
    link: {
      /** The menu with the next three, read out. */
      more: "Change or turn off the link for asking to join",
      copy: "Copy the link for asking to join",
      renew: {
        button: "Replace the link for asking to join",
        question: "Replace the link for asking to join?",
        text: "The link in earlier posts will stop working, so you'll need to edit them. People who are waiting stay on the list.",
        keep: "Keep this link",
        done: "Link for asking to join replaced",
        failed: "Couldn't replace the link. The old one still works.",
      },
      turnOff: {
        button: "Turn off the link for asking to join",
        question: "Turn off the link for asking to join?",
        text: "Nobody can send a new request until you turn it on again. People who are waiting stay on the list.",
        keep: "Keep this link",
        done: "Link for asking to join turned off",
        failed: "Couldn't turn off the link. It still works.",
      },
    },
  },

  /** Who has asked to join and waits for a club admin. */
  requests: {
    /** In "Couldn't load the requests to join." */
    what: "the requests to join",
    title: (n: number) => count(n, "request to join", "requests to join"),
    accept: "Accept",
    acceptSpoken: ({ name }: { name: string }) => `Accept ${name}`,
    acceptAll: (n: number) => `Accept all ${n}`,
    allQuestion: (n: number) => `Accept all ${n}?`,
    /** `folded`: how many of them the list does not show yet. `marked`: how many are not among them. */
    allText: ({ folded, marked }: { folded: number; marked: number }) =>
      [
        "They're in the club right away.",
        foldedAway(folded),
        marked > 0 &&
          `This leaves out ${persons(marked)} who ${marked === 1 ? "has" : "have"} the same name as someone else or ${marked === 1 ? "was" : "were"} removed before. Accept them separately.`,
      ]
        .filter(Boolean)
        .join(" "),
    notNow: "Not now",
    decline: "Decline",
    declineAll: (n: number) => `Decline all ${n}`,
    declineQuestion: (n: number) => `Decline all ${n}?`,
    declineText: ({ folded }: { folded: number }) =>
      ["They can ask again after about 14 days.", foldedAway(folded)]
        .filter(Boolean)
        .join(" "),
    keep: "Keep requests",
    /** The menu behind the heading, read out. */
    more: "More for these requests",
    sameName: "Same name as someone else",
    removed: "Was removed from the club before",
    showAll: (n: number) => `Show all ${n}`,
    /** `names`: of everyone it was done for. */
    done: (names: string[]) =>
      `${names.length === 1 ? names[0] : persons(names.length)} accepted`,
    doneText:
      "Lossify doesn't tell them. Post this message under the post or in the group chat.",
    /** While others still wait, the box with the message stands under them. */
    doneMore:
      "Lossify doesn't tell them. There's a message for them below the list.",
    /** For everyone who has asked: look at the link again. */
    copyResult: "Copy the answer message",
    declined: (names: string[]) =>
      `${names.length === 1 ? names[0] : persons(names.length)} declined`,
    declinedMore: "They can ask again after about 14 days.",
    /** Of those who were answered just now, this many were no longer waiting. */
    changed: (n: number) =>
      `${persons(n)} ${n === 1 ? "has withdrawn or was" : "have withdrawn or were"} answered by someone else.`,
    failed: "Couldn't answer the request. Try again.",
  },

  byEmail: {
    text: "Everyone you add here is asked to join when they sign in with that email address, even if they're in another club. Lossify doesn't send emails, so let them know.",
    label: "Email addresses",
    example: "linh@gmail.com, minh@gmail.com",
    add: (n: number) => `Add ${persons(n)}`,
    none: "Enter at least one email address.",
    misspelled: (words: string[]) =>
      `${first(words, 3)} ${words.length === 1 ? "isn't an email address" : "aren't email addresses"}. Check the spelling.`,
    added: (n: number) => `Invited ${persons(n)}`,
    nobodyNew: "No new email addresses",
    skipped,
    /** What was done with the others, in front of `misspelled`. */
    soFar: ({ added, ...others }: Skipped & { added: number }) =>
      [
        `${added > 0 ? `Invited ${persons(added)}` : "No new email addresses"}.`,
        skipped(others),
      ]
        .filter(Boolean)
        .join(" "),
  },
}
