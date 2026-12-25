import type { ReactNode } from "react"
import { Link } from "react-router-dom"

import { useGetAiStatusQuery } from "@/app/api/endpoints/ai"
import { useSession } from "@/app/session/use-session"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import { useTexts } from "@/texts"

/** What the AI is for, what it is given, who gets it and how to say no. */
export default function AboutAiPage() {
  const { workspaceId, membership } = useSession()
  const { data: status } = useGetAiStatusQuery(workspaceId ?? "", {
    skip: !workspaceId,
  })
  const { about: t } = useTexts("ai")

  return (
    <article className="mx-auto w-full max-w-3xl px-4 pt-6 pb-dock text-base md:px-8 md:pt-10">
      <PageHeader title={t.title}>{t.intro}</PageHeader>
      <div className="mt-8 grid gap-9 text-pretty">
        <Part title={t.does.title}>
          <List items={t.does.list} />
        </Part>
        <Part title={t.doesNot.title}>
          <List items={t.doesNot.list} />
        </Part>
        <Part title={t.how.title}>
          <p>{t.how.text}</p>
        </Part>
        <Part title={t.sent.title}>
          <p>{t.sent.to({ model: status?.model })}</p>
          <List items={t.sent.list} />
          <p>{t.sent.names}</p>
          <p>{t.sent.kept}</p>
        </Part>
        <Part title={t.kept.title}>
          <List items={t.kept.list} />
        </Part>
        <Part title={t.choices.title}>
          <p>{t.choices.text({ club: membership?.workspaceName })}</p>
          <Button
            className="mt-1 justify-self-start"
            nativeButton={false}
            render={<Link to="/app/me#assistant" />}
          >
            {t.choices.settings}
          </Button>
        </Part>
      </div>
    </article>
  )
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="font-poster text-section">{title}</h2>
      {children}
    </section>
  )
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="grid list-disc gap-1.5 pl-5 marker:text-muted-foreground">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}
