import type { WaitingRequestDto } from "@/contracts/api"
import { WaitingRequests } from "@/features/invitations/waiting-requests"
import { useTexts } from "@/texts"

/**
 * For somebody who is in a club and has asked another one to join. The page of the link shows the same, but the club may
 * have replaced the link since.
 */
export function MyRequests({ requests }: { requests: WaitingRequestDto[] }) {
  const t = useTexts().invitations.ask
  if (requests.length === 0) return null
  return (
    <section
      aria-labelledby="requests-title"
      className="rounded-xl bg-muted p-4"
    >
      <h2 id="requests-title" className="font-semibold">
        {t.waiting}
      </h2>
      <p className="mt-1 mb-4 text-sm text-pretty text-muted-foreground">
        {t.waitingOnMe}
      </p>
      <WaitingRequests requests={requests} />
    </section>
  )
}
