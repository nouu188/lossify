import { useUpdateWorkspaceMutation } from "@/app/api/endpoints/workspace"
import { Setting } from "@/components/shared/setting"
import type { WorkspaceDto } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

/** The switch that lets everybody in a show add backstage pictures, and not only its admins. */
export function WhoAddsPictures({ club }: { club: WorkspaceDto }) {
  const { common, settings } = useTexts("club")
  const t = settings.backstage
  const [update, { isLoading }] = useUpdateWorkspaceMutation()

  const save = async (membersAddPictures: boolean) => {
    try {
      await update({ wid: club.id, body: { membersAddPictures } }).unwrap()
      notify.success(membersAddPictures ? t.on : t.off)
    } catch (error) {
      notify.failed(error, common.notSaved, {
        retry: () => void save(membersAddPictures),
      })
    }
  }

  return (
    <section aria-labelledby="who-adds-pictures">
      <h2 id="who-adds-pictures" className="font-poster text-section">
        {t.title}
      </h2>
      <div className="mt-2">
        <Setting
          id="members-add-pictures"
          label={t.label}
          hint={t.text}
          checked={club.membersAddPictures}
          disabled={isLoading}
          onChange={(next) => void save(next)}
        />
      </div>
    </section>
  )
}
