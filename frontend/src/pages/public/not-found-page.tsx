import { Link, useLocation } from "react-router-dom"

import { PageState } from "@/components/states/page-state"
import { Button } from "@/components/ui/button"
import { PublicPage } from "@/pages/public/public-page"
import { useTexts } from "@/texts"

export default function NotFoundPage() {
  const t = useTexts()
  const { notFound: title, notFoundWhy } = t.shared.state
  const tab = t.signIn.notFound
  const inApp = useLocation().pathname.startsWith("/app")
  if (inApp) {
    return (
      <>
        <title>{`${tab} · Lossify`}</title>
        <PageState kind="not-found" />
      </>
    )
  }
  return (
    <PublicPage tab={tab} title={title} lead={notFoundWhy}>
      <Button
        variant="outline"
        className="justify-self-start"
        nativeButton={false}
        render={<Link to="/" />}
      >
        {t.common.goHome}
      </Button>
    </PublicPage>
  )
}
