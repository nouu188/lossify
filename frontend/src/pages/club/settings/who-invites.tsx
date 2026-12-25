import { Link } from "react-router-dom"

import { useUpdateWorkspaceMutation } from "@/app/api/endpoints/workspace"
import { Setting } from "@/components/shared/setting"
import type { WorkspaceDto } from "@/contracts/api"
import { workingLink } from "@/lib/invites"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

/** The switch that lets coordinators bring people into the club. */
export function WhoInvites({ club }: { club: WorkspaceDto }) {
  const { common, settings } = useTexts("club")
  const t = settings.inviting
  const [update, { isLoading }] = useUpdateWorkspaceMutation()

  const save = async (showAdminsInvite: boolean) => {
    try {
      await update({ wid: club.id, body: { showAdminsInvite } }).unwrap()
      if (showAdminsInvite) notify.success(t.on)
      else
        notify.success(t.off, workingLink(club.invite) ? t.offMore : undefined)
    } catch (error) {
      notify.failed(error, common.notSaved, {
        retry: () => void save(showAdminsInvite),
      })
    }
  }

  return (
    <section aria-labelledby="who-invites">
      <h2 id="who-invites" className="font-poster text-section">
        {t.title}
      </h2>
      <div className="mt-2">
        <Setting
          id="show-admins-invite"
          label={t.label}
          hint={t.text}
          checked={club.showAdminsInvite}
          disabled={isLoading}
          onChange={(next) => void save(next)}
        />
      </div>
      <Link
        to="/app/club/people#invite"
        className="text-sm font-medium underline underline-offset-4"
      >
        {t.seeLink}
      </Link>
    </section>
  )
}
