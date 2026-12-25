import { useAppSelector } from "@/app/hooks"

/** Offline when either the app saw a network failure or the browser says so. */
export function useOnline(): boolean {
  const storeOnline = useAppSelector((state) => state.appState.online)
  const browserOnline =
    typeof navigator === "undefined" ? true : navigator.onLine
  return storeOnline && browserOnline
}
