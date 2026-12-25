/** What the sentences get that is more than a name, a number or a day. */

/** Several people, among them perhaps the reader. English says "An and you", Vietnamese "bạn và An". */
export interface Who {
  /** The others. */
  names: string[]
  you: boolean
}

/** The two labels of a button that takes a message along: a phone shares it, a computer copies it. */
export interface Send {
  copy: string
  share: string
}

/** What somebody signs in for: to go on in Lossify, to ask a club to take them, or with an invite link to join it. */
export type SignInFor = "lossify" | "ask" | "join"
