import { createContext } from "react"

import type { Ink } from "@/contracts/constants"

/** The cover in scope, for what floats: it is drawn at the end of the page, outside the element that says data-ink. */
export const InkContext = createContext<Ink | undefined>(undefined)

/**
 * True inside a dialog or sheet. It stays where it is when the page scrolls, so what opens from it has to stay as well:
 * as part of the page it would be brought into view with every step of the focus, and the page would move behind it.
 * It lives here because a file of its own makes the first pages load the dialogs.
 */
export const OverPageContext = createContext(false)
