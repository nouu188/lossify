import { authApi, useSaveLanguageMutation } from "@/app/api/endpoints/auth"
import { store } from "@/app/store"
import type { Language } from "@/contracts/language"
import { choiceTaken, markNewChoice } from "@/features/language/new-choice"
import { notify } from "@/lib/notify"
import { rememberHere, switchLanguage, textsNow } from "@/texts"

/** The switch, wherever it stands: this page at once, this device, and the account when somebody is signed in. */
export function useChooseLanguage() {
  const [save] = useSaveLanguageMutation()
  const choose = async (language: Language): Promise<void> => {
    try {
      await switchLanguage(language)
    } catch {
      notify.error(textsNow().language.failed, {
        retry: () => {
          // Without signal a fresh page would show less than this one.
          if (!navigator.onLine) return void choose(language)
          // Pressed again on the same page it may fail for ever; a fresh page starts in the language asked for.
          rememberHere(language)
          markNewChoice()
          window.location.reload()
        },
      })
      return
    }
    rememberHere(language)
    markNewChoice()
    const me = authApi.endpoints.getMe.select()(store.getState()).data
    // Nobody is told when it does not reach the account now: the next visit tries again (keep-language.tsx).
    if (me && !("error" in (await save({ language })))) choiceTaken()
  }
  return choose
}
