import { createContext } from "react"

import type { Ink } from "@/contracts/constants"

/** The cover in scope, for what floats: it is drawn at the end of the page, outside the element that says data-ink. */
export const InkContext = createContext<Ink | undefined>(undefined)
