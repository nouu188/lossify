import { PROBLEM_WORDS, type ProblemWords } from "@/contracts/problem-words"

/** The sentences of the server, and better ones where the page knows more than the server. */
export const problems: ProblemWords = {
  ...PROBLEM_WORDS,
  "not-from-here": "This request was blocked. Reload the page and try again.",
  "database-down": "Lossify is unavailable right now. Try again in a moment.",
  "sign-in":
    "You've been signed out. Sign in again to continue. Your changes are saved on this device.",
  "invite/invalid": "This invite link doesn't work any more.",
  // Who proposed it matters while it is an idea.
  "song/exists": (song) =>
    PROBLEM_WORDS["song/exists"](
      song.inLineup ? { ...song, proposedBy: null } : song
    ),
  "rehearsal/exists": "This rehearsal already exists.",
}
