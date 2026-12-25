/**
 * The languages of the app. No imports: index.html, the server and every page may use it.
 * Canonical copy: <repo>/contracts/language.ts, synced by scripts/sync-contracts.sh.
 */

export const LANGUAGES = ["vi", "en"] as const
export type Language = (typeof LANGUAGES)[number]

/** For everybody who has not chosen, whatever their browser says. */
export const DEFAULT_LANGUAGE: Language = "vi"

/** Each in its own words, so that nobody has to read the other one to leave it. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  vi: "Tiếng Việt",
  en: "English",
}

export const isLanguage = (value: unknown): value is Language =>
  LANGUAGES.includes(value as Language)
