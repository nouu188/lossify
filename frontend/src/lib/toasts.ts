import { Toast } from "@base-ui/react/toast"

import { latePart } from "@/lib/late-part"

const list = Toast.createToastManager()

/** What shows them comes once the page stands, or with the first message. */
export const toasterCode = latePart(async () => {
  const { Toaster } = await import("@/components/ui/toast")
  return Toaster
})

/** What happened before anything could show it, in order. null once it is shown at once. */
let before: (() => void)[] | null = []
let count = 0

/** The Toaster says so when it is there. */
export function toasterIsHere() {
  const missed = before ?? []
  before = null
  missed.forEach((run) => run())
}

function whenShown(run: () => void) {
  if (!before) return run()
  before.push(run)
  // A message that cannot be shown must not be one more thing that goes wrong.
  toasterCode.get().catch(() => undefined)
}

type Message = Parameters<typeof list.add>[0]

/** The list of messages, for code outside of React too. `notify` has the usual ones. */
export const toast = {
  ...list,
  add(message: Message): string {
    const id = message.id ?? `message-${++count}`
    whenShown(() => list.add({ ...message, id }))
    return id
  },
  close(id?: string) {
    whenShown(() => list.close(id))
  },
  update(id: string, changes: Parameters<typeof list.update>[1]) {
    whenShown(() => list.update(id, changes))
  },
}
