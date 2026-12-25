import { use, useSyncExternalStore } from "react"

import {
  DEFAULT_LANGUAGE,
  isLanguage,
  LANGUAGES,
  type Language,
} from "@/contracts/language"
import { PACKS, type OwnTexts, type Pack, type TextsOf } from "@/texts/packs"

export type Texts = TextsOf<"core">

/** Also read by index.html, before any of this has arrived. */
export const LANGUAGE_KEY = "Lossify.lang"

let current: Language = DEFAULT_LANGUAGE
/** The last one asked for. Differs from `current` while its texts are on the way. */
let wanted: Language = DEFAULT_LANGUAGE
const ready = new Map<string, object>()
const coming = new Map<string, Promise<object>>()
const listeners = new Set<() => void>()

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Outside of React, like textsNow: for a request, or for a text that is there in one language only. */
export const languageNow = () => current

export const useLanguage = (): Language =>
  useSyncExternalStore(subscribe, languageNow)

/**
 * The texts in the language in use. Everything that shows a text gets it from here, so a switch renders in place:
 * nothing is mounted again, and what is being typed or played stays.
 */
export function useTexts(): Texts
export function useTexts<P extends Pack>(pack: P): TextsOf<P>
export function useTexts(pack: Pack = "core") {
  const language = useLanguage()
  // Pages load their pack along with their code (router.tsx). Where that was forgotten, React waits here.
  return ready.get(`${language}/${pack}`) ?? use(loadTexts(pack, language))
}

/** For the few places outside of React, at the moment they speak. Never keep the answer. */
export const textsNow = () => ready.get(`${current}/core`) as Texts

export function loadTexts<P extends Pack>(
  pack: P,
  language: Language = current
): Promise<TextsOf<P>> {
  const id = `${language}/${pack}`
  let texts = coming.get(id)
  if (!texts) {
    texts = Promise.all([
      pack === "core" ? {} : loadTexts("core", language),
      PACKS[language][pack](),
    ]).then(([core, own]) => {
      const all = { ...core, ...own.default }
      ready.set(id, all)
      return all
    })
    // Without signal: the next one who asks tries again.
    texts.catch(() => coming.delete(id))
    coming.set(id, texts)
  }
  return texts as Promise<TextsOf<P>>
}

function show(language: Language) {
  current = language
  document.documentElement.lang = language
  listeners.forEach((listener) => listener())
}

/** What is on the page now and has not arrived in the other language yet. */
const missingIn = (language: Language): Pack[] =>
  [...ready.keys()].flatMap((id) => {
    const [from, pack] = id.split("/") as [Language, Pack]
    return from === current && !ready.has(`${language}/${pack}`) ? [pack] : []
  })

/** Shows the other language once all of its texts are here. Rejects when they did not arrive: then nothing changed. */
export async function switchLanguage(language: Language): Promise<void> {
  wanted = language
  let missing: Pack[]
  while ((missing = missingIn(language)).length > 0) {
    // A browser may remember that a module did not load and never ask again, so don't let it try for nothing.
    if (!navigator.onLine) throw new Error("No connection")
    await Promise.all(missing.map((pack) => loadTexts(pack, language)))
  }
  // Somebody was faster than the network and chose again.
  if (wanted === language && current !== language) show(language)
}

/** What was chosen on this device. null: nothing yet. */
export function chosenHere(): Language | null {
  try {
    const value = localStorage.getItem(LANGUAGE_KEY)
    return isLanguage(value) ? value : null
  } catch {
    return null
  }
}

export function rememberHere(language: Language) {
  try {
    localStorage.setItem(LANGUAGE_KEY, language)
  } catch {
    // Storage blocked: the choice lasts as long as the page.
  }
}

async function start(): Promise<void> {
  const first = chosenHere() ?? DEFAULT_LANGUAGE
  const others = LANGUAGES.filter((language) => language !== first)
  let failure: unknown
  for (const language of [first, ...others]) {
    try {
      await loadTexts("core", language)
      wanted = language
      show(language)
      // Another tab of this device.
      window.addEventListener("storage", (event) => {
        if (event.key === LANGUAGE_KEY && isLanguage(event.newValue))
          void switchLanguage(event.newValue).catch(() => undefined)
      })
      return
    } catch (error) {
      failure ??= error
    }
  }
  throw failure
}

let started: Promise<void> | undefined

/** Before the first render. Without signal the language that is on the device is better than an empty page. */
export const startTexts = (): Promise<void> => (started ??= start())

/**
 * For the router, which begins to load the first page before anything is shown: only once the language is settled.
 * index.html has asked for the same files already, so waiting costs nothing.
 */
export const pageTexts = async (...packs: Pack[]): Promise<void> => {
  await startTexts()
  await Promise.all(packs.map((pack) => loadTexts(pack)))
}

/** Tests only: texts that are simply there. */
export function putTexts(language: Language, packs: OwnTexts) {
  for (const pack of Object.keys(packs) as Pack[]) {
    const all = { ...packs.core, ...packs[pack] }
    ready.set(`${language}/${pack}`, all)
    coming.set(`${language}/${pack}`, Promise.resolve(all))
  }
  wanted = language
  if (language !== current) show(language)
}
