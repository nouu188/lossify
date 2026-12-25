import { useNavigate } from "react-router-dom"

import { useLogoutMutation, type LogoutOptions } from "@/app/api/endpoints/auth"
import { maySignOut } from "@/features/backstage/ask-before-sign-out"
import { notify } from "@/lib/notify"
import { textsNow } from "@/texts"

/** Logs out and opens `next`. Unless the server confirms it the person stays where they are and is told. */
export function useSignOut(next = "/login") {
  const navigate = useNavigate()
  const [logout, { isLoading }] = useLogoutMutation()

  const signOut = async (options: LogoutOptions = {}): Promise<void> => {
    if (!(await maySignOut())) return
    try {
      await logout(options).unwrap()
      navigate(next, { replace: true })
    } catch (error) {
      notify.failed(error, textsNow().shared.state.signOutFailed, {
        retry: () => void signOut(options),
      })
    }
  }

  return { signOut, isSigningOut: isLoading }
}
