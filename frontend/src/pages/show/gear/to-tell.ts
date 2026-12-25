/** By reader and show. As long as the app is open: a look at the songs or at Home tells nobody anything. */
const chosen = new Map<string, string[]>()

/** The people somebody has chosen to bring something, until they have shared or copied a message about it. */
export function toTellOf(meId: string, spaceId: string) {
  const key = `${meId} ${spaceId}`
  const read = () => chosen.get(key) ?? []
  return {
    read,
    add: (ids: string[]) =>
      void chosen.set(key, [...new Set([...read(), ...ids])]),
    clear: () => void chosen.delete(key),
  }
}
