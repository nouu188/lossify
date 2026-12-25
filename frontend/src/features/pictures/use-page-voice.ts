import { useEffect, useState } from "react"

const REST_MS = 300

/** Says which picture this is once somebody stops turning them. Not the first one: that has the focus. */
export function usePageVoice(words: string): string {
  const [said, setSaid] = useState({ words, isNew: false })
  useEffect(() => {
    if (words === said.words) return
    const timer = setTimeout(() => setSaid({ words, isNew: true }), REST_MS)
    return () => clearTimeout(timer)
  }, [words, said.words])
  return said.isNew ? said.words : ""
}
