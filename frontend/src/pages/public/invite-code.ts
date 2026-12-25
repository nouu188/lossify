/** The code in an invite link, also when somebody pastes the whole chat message around it. null: no invite link. */
export function inviteCodeFrom(text: string): string | null {
  const inLink = /\/join\/([\w-]+)/.exec(text)
  if (inLink) return inLink[1]
  const alone = text.trim()
  return /^[\w-]{20,}$/.test(alone) ? alone : null
}
