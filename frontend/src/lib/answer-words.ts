import { Check, Clock, X, type LucideIcon } from "lucide-react"

import type { RehearsalReply } from "@/contracts/api"

/** What people can answer to a rehearsal, in the order of the buttons. Their words are `t.shared.answers`. */
export const ANSWER_ICONS: Record<RehearsalReply, LucideIcon> = {
  yes: Check,
  late: Clock,
  no: X,
}
export const ANSWER_KINDS = Object.keys(ANSWER_ICONS) as RehearsalReply[]
