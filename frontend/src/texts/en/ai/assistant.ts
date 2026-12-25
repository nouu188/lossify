import type { ReactNode } from "react"

import type { AiToolName } from "@/contracts/ai"
import type { Day, When } from "@/texts/day"
import { count, day, when } from "@/texts/en/words"
import { say, type Wrap } from "@/texts/say"

/** What it only reads with. The others prepare a change, which stands on a card. */
export type ReadTool = Exclude<AiToolName, `propose_${string}`>

const LOOKS_AT: Record<AiToolName, string> = {
  get_show: "the show",
  get_my_schedule: "your songs and rehearsals",
  list_rehearsals: "the rehearsals",
  find_times: "free times",
  check_show: "what's still to do",
  search_songs: "the club's songs",
  propose_song: "a new song",
  propose_move: "a new running order",
  propose_part: "who plays what",
  propose_key: "a new key",
  propose_rehearsal: "a new rehearsal",
}

/** The window of Lossify AI, the ready answers for clubs without it, and its settings on Me and in the club. */
export const assistant = {
  /** On the window. "AI" stands behind it on a badge of its own. */
  title: "Ask",
  /** The same window with the ready answers, where no AI answers. */
  quickTitle: "Ask",
  /** What it does, for someone who has not turned it on. */
  does: "Lossify AI answers questions about your shows and prepares changes for you to check.",
  turnOn: "Turn on Lossify AI",

  menu: {
    label: "Chat options",
    startNew: "Start a new chat",
    deleteChats: "Delete my AI chats",
    about: "How Lossify AI works",
    settings: "AI settings",
  },
  deleteChats: {
    title: "Delete your AI chats?",
    why: "This deletes your chats from Lossify now. Copies held by Anthropic are normally deleted within 30 days. Changes you've already applied to a show stay.",
    confirm: "Delete chats",
    done: "Deleted your AI chats",
    failed: "Couldn't delete your AI chats.",
  },

  /** What people ask most: the first questions of a chat, and the ready answers. */
  questions: {
    practise: "What should I practise next?",
    rehearsal: "When is my next rehearsal?",
    /** For whoever runs the show. In the chat the show is the one on the page. */
    missing: "What's still missing in this show?",
    missingIn: ({ show }: { show: string }) =>
      `What's still missing in ${show}?`,
    meet: "When can everyone meet for 2 hours?",
    findTime: "How do I find a time that suits everyone?",
  },

  chat: {
    label: "Chat",
    /** In "Couldn't load your chat." */
    yours: "your chat",
    notAPerson:
      "You're chatting with an AI, not a person. It can be wrong, so check names, keys and times before you rely on them.",
    /** `show`: the one on the page. */
    start: ({ show }: { show: string | undefined }) =>
      `What do you want to know${show ? ` about ${show}` : ""}?`,
    canChange:
      "It can also prepare changes, such as “suggest a song for this show” or “move the last song to the start”. You decide whether to apply them.",
    field: "Message to Lossify AI",
    placeholder: "Ask about your shows",
    send: "Send",
    stop: "Stop the answer",
    notSent: "Couldn't send your message. Try again.",
    /** `left`: how many messages, once there are only a few. */
    hint: ({ left }: { left: number | null }) =>
      `Don't include health, ID or bank details.${left === null ? "" : ` ${left === 0 ? "No messages" : count(left, "message")} left today.`}`,
  },

  answer: {
    /** Read out in front of each message. */
    fromYou: "You:",
    fromAi: "Lossify AI:",
    thinking: "Thinking",
    /** What it does right now. */
    doing: (tool: AiToolName) =>
      `${tool.startsWith("propose_") ? "Preparing" : "Looking at"} ${LOOKS_AT[tool]}`,
    /** Everything it read for the answer. */
    lookedAt: (tools: ReadTool[]) =>
      `Looked at ${tools.map((tool) => LOOKS_AT[tool]).join(", ")}`,
    /** Why there is no whole answer. */
    ended: {
      "too-long":
        "The answer was cut off because it got too long. Ask about a smaller part.",
      "step-limit": "This took too many steps. Try a simpler question.",
      refused: "The AI can't help with that.",
      stopped: "Stopped.",
      busy: "The AI is busy right now. Try again in a minute.",
      "spend-limit":
        "Lossify AI has reached its limit for this month. Everything else still works.",
      failed: "Something went wrong before the answer was finished. Try again.",
    },
    report: "Report this answer",
  },

  /** The card with a change that the AI has prepared. */
  suggestion: {
    pending: "Suggested change. Nothing is saved until you apply it.",
    /** `before` can be empty. `arrow` is drawn, its words are read out. `spoken` is only heard. */
    change: ({
      before,
      after,
      faint,
      spoken,
      arrow,
    }: {
      before: string
      after: ReactNode
      faint: Wrap
      spoken: Wrap
      arrow: Wrap
    }) =>
      say`${spoken("from ")}${faint(before || "nothing")}${arrow("to")}${after}`,
    apply: "Apply change",
    applying: "Applying…",
    discard: "Discard",
    failed: "Couldn't apply the change. Nothing was changed. Try again.",
    applied: "You applied this change.",
    discarded: "Discarded. Nothing was changed.",
    expired: "This suggestion has expired. Ask again for a new one.",
  },

  report: {
    title: "What's wrong with this answer?",
    goesTo: "Your report goes to your club admins, not to the AI company.",
    reason: "Reason",
    reasons: {
      wrong: "Wrong information",
      unsafe: "Offensive or unsafe",
      private: "Shares something private",
      other: "Something else",
    },
    withText: "Let them read the answer too",
    send: "Send report",
    sending: "Sending…",
    done: "Report sent. Your club admins can see it.",
    failed: "Couldn't send your report.",
  },

  /** Ready answers from the club's own data. */
  quick: {
    source: "Based on your club's data, without AI.",
    offInClub:
      "Lossify AI is off for this club. A club admin can turn it on in the club's settings.",

    allReady: "You're ready for all your songs.",
    noShowAhead: "You have no upcoming shows.",
    /** `inCharge`: the reader can choose who plays what. */
    noSong: ({ inCharge }: { inCharge: boolean }) =>
      `You don't have a song yet. ${inCharge ? "Choose who plays what in the show's setlist." : "Show admins choose who plays what."}`,
    /** In a row, behind how ready the reader is for the song. */
    neededOn: ({ day: d }: { day: Day }) => `Rehearsal ${day(d)}`,

    noRehearsal: "You have no upcoming rehearsals.",
    /** `place` can be empty. */
    rehearsal: ({
      when: w,
      place,
      show,
      bold,
    }: {
      when: When
      place: string
      show: string
      bold: Wrap
    }) => say`${bold(when(w))}${place && `, ${place}`}. It's for ${show}.`,
    openRehearsals: "Open rehearsals",

    nothingMissing: ({ show }: { show: string }) =>
      `There's nothing left to do for the songs in ${show}.`,
    openLineup: "Open the setlist",

    findTime:
      "Choose the songs, and Lossify finds the times when most people are free.",
    findTimeForMember:
      "Show admins plan rehearsals around everyone's free time. Keep yours up to date so they know when you can come.",
    updateFreeTime: "Update my free time",
  },

  /** On Me. */
  mine: {
    does: "Answers questions about your shows and prepares changes for you to check.",
    offInClub: "Lossify AI is off for your club.",
    notYet: "Your club can't use Lossify AI yet.",
    howItWorks: "How it works",
    use: "Use Lossify AI",
    useWhy:
      "Your messages go to an AI company in the US. You can turn this off at any time.",
    turnedOff: "Turned off Lossify AI",
    leaveOut: "Leave me out of AI requests",
    leaveOutWhy:
      "When others use the AI, nothing about you is sent. Your parts are only marked “a member who opted out”.",
    leftOut: "You're now left out of AI requests",
    included: "You're no longer left out of AI requests",
    download: "Download my chats",
  },

  /** In the settings of the club. */
  club: {
    notYet:
      "Your club can't use Lossify AI yet. The person who runs this server has to turn it on first. Everything else works without it.",
    whatItDoes: "What it does and what it sends",
    allow: "Allow Lossify AI in this club",
    allowWhy:
      "Members still decide for themselves. Check your university's rules for sending member data abroad before you allow it.",
    allowed: "Members can now turn on Lossify AI",
    notAllowed: "Turned off Lossify AI for the club",
    reported: "Reported answers",
    textNotShared:
      "The answer isn't available. The person didn't share it, or has deleted their chats.",
  },
}
