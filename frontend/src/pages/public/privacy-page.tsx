import type { MouseEvent, ReactNode } from "react"
import { useLocation, useNavigate } from "react-router-dom"

import { useGetAuthConfigQuery } from "@/app/api/endpoints/auth"
import { BackLink } from "@/components/shared/back-link"
import { hostingOf } from "@/lib/hosting"
import { useTexts } from "@/texts"

const IS_EMAIL = /^[^\s@]+@[^\s@]+$/

/** What Lossify stores of people, who sees it and how long. Open to everybody: Google and the law ask for it. */
export default function PrivacyPage() {
  const { privacy: t, common } = useTexts()
  const contact = useGetAuthConfigQuery().data?.privacyContact ?? null
  const title = common.pages.privacy
  const hosting = hostingOf(import.meta.env)
  const others = {
    title: t.others.title,
    list: [...(hosting ? t.online(hosting) : []), ...t.others.list],
  }
  const navigate = useNavigate()
  const isFirstPage = useLocation().key === "default"
  // The page before may hold a half-filled form. Whoever opens the address by itself goes to the start.
  const goBack = (event: MouseEvent) => {
    if (isFirstPage) return
    event.preventDefault()
    void navigate(-1)
  }

  return (
    <article className="grid w-full max-w-prose gap-9 lg:my-auto">
      <title>{`${title} · Lossify`}</title>
      <div>
        <BackLink to="/" onClick={goBack} className="-mt-2 mb-2">
          {common.back}
        </BackLink>
        <h1 className="font-poster text-title">{title}</h1>
        <p className="mt-2 text-pretty text-muted-foreground">{t.lead}</p>
      </div>
      {[t.stored, t.seenBy, t.kept, t.server, others, t.rights].map(
        ({ title, list }) => (
          <Part key={title} title={title}>
            <ul className="grid list-disc gap-1.5 pl-5 text-pretty marker:text-muted-foreground">
              {list.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </Part>
        )
      )}
      <Part title={t.contact.title}>
        <p className="wrap-anywhere">
          {contact === null ? (
            t.contact.clubAdmin
          ) : IS_EMAIL.test(contact) ? (
            <a
              href={`mailto:${contact}`}
              className="font-medium underline underline-offset-4"
            >
              {contact}
            </a>
          ) : (
            contact
          )}
        </p>
      </Part>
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
