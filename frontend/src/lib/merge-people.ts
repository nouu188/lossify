/** The people someone added and took off since `before`, applied to the list as it is now. */
export function mergePeople(
  before: string[],
  after: string[],
  now: string[]
): string[] {
  // Nobody else changed it: also the order is the one meant, which matters when a change is undone.
  if (now.length === before.length && now.every((id, i) => id === before[i]))
    return after
  return [
    ...now.filter((id) => after.includes(id) || !before.includes(id)),
    ...after.filter((id) => !before.includes(id) && !now.includes(id)),
  ]
}
