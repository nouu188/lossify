import type { WaitingRequestDto } from "@/contracts/api"
import { WithdrawButton } from "@/features/invitations/withdraw-button"

/** Clubs the reader has asked to join that have not answered, newest first. */
export function WaitingRequests({
  requests,
}: {
  requests: WaitingRequestDto[]
}) {
  return (
    <ul className="grid gap-5">
      {requests.map((request) => (
        <li
          key={request.id}
          className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3"
        >
          <p className="min-w-0 font-semibold wrap-anywhere">
            {request.workspaceName}
          </p>
          <WithdrawButton request={request} inList />
        </li>
      ))}
    </ul>
  )
}
