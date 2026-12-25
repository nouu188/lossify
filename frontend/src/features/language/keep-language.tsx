import { useEffect } from "react"

import { authApi, useSaveLanguageMutation } from "@/app/api/endpoints/auth"
import { choiceTaken, hasNewChoice } from "@/features/language/new-choice"
import { chosenHere, rememberHere, switchLanguage } from "@/texts"

/**
 * The language follows the person. Whoever chose one in this visit takes it into the account; otherwise the account
 * decides; without either the device stays as it is.
 */
export function KeepLanguage() {
  // Reads what is known. It never asks by itself: on the pages before sign-in nobody is signed in.
  const { user } = authApi.endpoints.getMe.useQueryState().data ?? {}
  const id = user?.id
  const saved = user?.language ?? null
  const [save] = useSaveLanguageMutation()

  useEffect(() => {
    if (!id) return
    const here = chosenHere()
    if (hasNewChoice() && here && here !== saved) {
      void save({ language: here }).then(
        (answer) => !("error" in answer) && choiceTaken()
      )
      return
    }
    choiceTaken()
    if (!saved) return
    rememberHere(saved)
    // Without signal the page stays readable in the language it has.
    void switchLanguage(saved).catch(() => undefined)
  }, [id, saved, save])

  return null
}
