import { say, type Wrap } from "@/texts/say"
import type { SignInFor } from "@/texts/values"

const TO_DO: Record<SignInFor, string> = {
  lossify: "to sign in",
  ask: "to ask to join, or to see the answer",
  join: "to join",
}

/** The page to sign in, and the pages that stand there when an address leads nowhere or a page does not open. */
export const signIn = {
  tab: "Sign in",
  title: "Get the show ready",
  lead: "Sign in to see your songs, your keys and your next rehearsal.",
  again: "Sign in again",
  ended: "You've been signed out. What you typed is saved on this device.",
  /** Under "Start a club", for someone who is not signed in. */
  startClubLead:
    "Plan setlists, keys, rehearsals and who plays what. Sign in, then give your club a name.",
  signingIn: "Signing in…",
  cancelled: "Sign-in was cancelled. Try again.",
  failed: "Couldn't sign you in. Try again.",
  /** A sign-in has to be saved too. */
  full: "Nobody can sign in at the moment, because the free plan of the database is used up. Tell the person who runs the Lossify server.",
  notSetUp: "Sign-in isn't set up on this server yet.",
  unreachable: "Couldn't reach Lossify. Check your connection and try again.",
  clubIsHere:
    "Is your club already here? Open the invite link from your club admin instead.",
  newHere: "New here? Open the invite link from your club admin.",
  newHereOrStart: ({ link }: { link: Wrap }) =>
    say`New here? Open the invite link from your club admin, or ${link("start a new club")}.`,
  /** Google's button did not arrive. */
  googleBlocked:
    "Couldn't load Google sign-in. Check your connection and try again. If you use an ad blocker, allow accounts.google.com on this page.",
  /** Google's window was closed, or never opened. */
  stuck:
    "Can't sign in? Try again, or open this link in another browser, such as Chrome or Safari.",

  /** Inside another app, whose own small browser Google refuses. */
  inApp: {
    /** `app`: "Facebook", null when nobody can tell which one it is. */
    why: ({ app, to }: { app: string | null; to: SignInFor }) =>
      `You can't sign in with Google inside ${app ? `the ${app} app` : "this app"}. Open this page in your browser ${TO_DO[to]}.`,
    open: "Open in browser",
    copied: "Copied. Paste it into Chrome or Safari.",
    /** `canOpen`: the button above is there, but may do nothing. */
    byHand: ({ canOpen }: { canOpen: boolean }) =>
      `${canOpen ? "Didn't open? " : ""}Tap the three dots or the share button on this page and choose to open it in a browser. Or copy the link and paste it into Chrome or Safari.`,
  },

  /** The form for people who work on Lossify. */
  dev: {
    title: "Developer sign-in",
    lead: "For local use only. Enter the email of a demo account or a new one, and the developer code.",
    email: "Email",
    code: "Developer code",
    submit: "Sign in",
  },

  /** In the tab of the browser, on the page of another address. */
  notFound: "Page not found",
  /** A page that did not open. */
  broken: {
    /** A mistake in the page itself. */
    fault: "Something went wrong on this page",
    faultWhy: "Reload the page. If it happens again, tell your club admin.",
    notLoaded: "Couldn't load this page",
    notLoadedWhy:
      "Lossify may have been updated, or your connection is weak. Reload to try again. Anything you typed is still saved on this device.",
    offline: "This page needs a connection",
    offlineWhy:
      "You're offline. The page will open once you're connected again.",
    reload: "Reload",
    tryAgain: "Try again",
  },
}
