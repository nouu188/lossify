import type { Hosting, Place } from "@/lib/hosting"

const PLACES: Record<Place, string> = {
  singapore: "Singapore",
  tokyo: "Tokyo, Japan",
  mumbai: "Mumbai, India",
  ireland: "Ireland",
  frankfurt: "Frankfurt, Germany",
  virginia: "Virginia, United States",
  ohio: "Ohio, United States",
  oregon: "Oregon, United States",
}

/**
 * What Lossify does with what it knows about people, for everyone who opens /privacy, also before they sign in. Every
 * line must stay true of the code (SECURITY.md, "The walls") and say the same in both languages.
 */
export const privacy = {
  lead: "What Lossify stores about you, who can see it and how long it stays.",
  stored: {
    title: "What Lossify stores",
    list: [
      "From Google: your name, profile picture, email and the ID of your Google account.",
      "From you, or filled in for you by an admin: voices and instruments, free time, rehearsal answers, what you bring to a show and whether you can.",
      "From you: how well you know your songs, your keys, the ideas you like, your language, your calendar link and what you write in Lossify.",
      "From show admins: links to albums of your shows in Google Drive, never those pictures.",
      "From you: the pictures you add to Backstage, without the place and the name of your phone.",
      "When you ask to join: what you enter and when you sent it.",
      "When you help sort pictures: your answers, and which pictures you have at the moment.",
      "On your device: a cookie that keeps you signed in, how you like Lossify to look, the setlist for the stage, backstage pictures that couldn't be sent yet (for up to 7 days), which original pictures you downloaded and, until you close the tab or sign out, what you've been typing.",
    ],
  },
  seenBy: {
    title: "Who can see it",
    list: [
      "Your request to join and your email: club admins only.",
      "Free time and rehearsal answers with their reasons: only you, the admins of your shows and club admins. While a rehearsal time is being chosen, everyone needed there also sees who suggested which time, who can come, and how many come late or can't.",
      "What you bring to a show: everyone in that show and club admins. Whether you can bring it: only you, the admins of that show and club admins.",
      "Name, profile picture, voices and instruments: show admins, club admins and everyone in the same show.",
      "How well you know a song, your keys and the ideas you like: everyone in the same show and club admins.",
      "Albums of a show: everyone in that show and club admins. While a show admin asks the whole club to sort them, every club member too, about 40 at a time. Outside Lossify, anyone who has the Google Drive link.",
      "Backstage pictures: everyone in the show and club admins. Kept ones: also the admins of a later show at the same place, without names. Whoever can see a picture can save it.",
      "The person who runs the server can read everything stored on it.",
    ],
  },
  kept: {
    title: "How long it stays",
    list: [
      "Requests without an answer: about 30 days. Declined requests: about 14 days.",
      "Accounts in no club: 30 days after leaving the last one or last signing in, whichever is later. Longer while a request to join is stored.",
      "Reasons in rehearsal answers: 30 days after the rehearsal, or until you delete them.",
      "Answers to rehearsal times that were never set: about 7 days after the last of those times.",
      "Which pictures you have while you help sort: up to 40 minutes after your last answer. The answers stay with the pictures, without your name.",
      "Backstage pictures: until 30 days after the show, then they're erased within 3 days. Kept ones: 2 years.",
      "Club history: up to a year.",
      "Chats with Lossify AI: 30 days after the last message. Reported answers: 180 days.",
    ],
  },
  server: {
    title: "Server log and backups",
    list: [
      "When someone signs in or is refused access, the server writes down the IP address and the account's ID to find the cause of problems.",
      "Only the person who runs the server can read this. They decide how long to keep it, and how long to keep backups, which can still hold deleted data.",
    ],
  },
  others: {
    title: "Other companies",
    list: [
      "Google: when you sign in, when a page shows someone's profile picture, and when you look at the pictures of a show or at sheet music. Your browser then loads them from Google Drive, so Google sees your IP address and the address of this app.",
      "YouTube, Spotify and SoundCloud: when you play a recording.",
      "Anthropic, an AI company in the United States: your messages, only after you agree to use Lossify AI. When others in your club use it, details about you can be sent with a code instead of your name. You can opt out under Me.",
    ],
  },
  /** Under "Other companies", before them, where Lossify is not on a server of its own. `null`: nobody has set the place. */
  online: ({ server, data }: Hosting): string[] => [
    "Vercel sends you the pages. Whatever goes between you and Lossify passes through it, so it can see that and your IP address.",
    `Render runs the server${server ? ` in ${PLACES[server]}` : ""}. It can see whatever passes through the server.`,
    `Turso keeps the database${data ? ` in ${PLACES[data]}` : ""}. Everything Lossify stores is there, including the backstage pictures.`,
    "Vercel and Render may keep a log of requests for a time, with IP addresses and page addresses. The address of a private calendar or an invite link opens it for anyone who has it.",
  ],
  rights: {
    title: "Your rights",
    list: [
      "Change your details or leave a club under Me.",
      "Withdraw a request on the page where you sent it or under Me.",
      "If you're in a backstage picture, you can delete it in Lossify right away. If you're not in the show, ask a club admin.",
      "To see or delete all your data, use the contact below.",
    ],
  },
  contact: {
    title: "Contact",
    /** When nobody is named on this server. */
    clubAdmin: "An admin of your club.",
  },
}
