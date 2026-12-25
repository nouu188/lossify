import { normalizeText } from "@/contracts/logic"
import type { PersonToFind } from "@/layouts/use-people-to-find"

/**
 * Everybody with these letters in their name, the likeliest first: whose whole name it is, then whose first, middle or
 * last name starts with it ("An" means An before Lan), and among equals the people of the reader's shows.
 */
export function peopleNamed<T extends Pick<PersonToFind, "name" | "shows">>(
  search: string,
  people: T[]
): T[] {
  const typed = normalizeText(search)
  const likely = ({ name, shows }: T) => {
    const known = normalizeText(name)
    return (
      (known === typed ? 4 : 0) +
      (` ${known}`.includes(` ${typed}`) ? 2 : 0) +
      (shows.length > 0 ? 1 : 0)
    )
  }
  return people
    .filter(({ name }) => normalizeText(name).includes(typed))
    .sort((a, b) => likely(b) - likely(a))
}
