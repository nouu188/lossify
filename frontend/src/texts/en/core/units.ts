import { count, minutes, number, shortNumber } from "@/texts/en/words"

/**
 * Numbers and amounts that stand alone: in a row, in a badge, under a heading. Inside a sentence they belong to the
 * sentence: it gets the number and writes it with words.ts.
 */
export const units = {
  /** "1,204" */
  number: (n: number) => number(n),
  /** "1.2k", for places too narrow for the whole number. */
  shortNumber: (n: number) => shortNumber(n),
  songs: (n: number) => count(n, "song"),
  rehearsals: (n: number) => count(n, "rehearsal"),
  people: (n: number) => count(n, "person", "people"),
  /** How long something takes: "48 min", "1 h 5 min", "2 h". */
  minutes: (n: number) => minutes(n),
}
