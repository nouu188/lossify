import { Check } from "lucide-react"

import { cn } from "@/lib/utils"
import type { FirstStep } from "@/pages/club/overview/first-steps"
import { NeedButton } from "@/pages/club/overview/need-button"
import { useTexts } from "@/texts"

/** All steps, done ones ticked. The poster above says what the next one takes, and has its button. */
export function StepList({ steps }: { steps: FirstStep[] }) {
  const { steps: t } = useTexts("club").overview
  const next = steps.findIndex((step) => !step.done)
  return (
    <section aria-labelledby="first-steps">
      <h2 id="first-steps" className="font-poster text-section">
        {t.title}
      </h2>
      <ol className="mt-2 divide-y">
        {steps.map((step, i) => (
          <li
            key={step.title}
            aria-current={i === next ? "step" : undefined}
            className="flex gap-4 py-4"
          >
            <span
              className={cn(
                "flex w-8 shrink-0 justify-center font-poster text-3xl leading-[1.15]",
                step.done && "text-success-text",
                i > next && !step.done && "text-muted-foreground"
              )}
            >
              {step.done ? (
                <Check
                  className="mt-1 size-7"
                  strokeWidth={3}
                  role="img"
                  aria-label={t.ticked}
                />
              ) : (
                <span aria-hidden="true">{i + 1}</span>
              )}
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">{step.title}</h3>
              <p className="text-sm text-pretty break-words text-muted-foreground">
                {i === next ? t.here : step.text}
              </p>
              {/* Not in this order? Then a later one has its own button. */}
              {i > next && !step.done && step.action && (
                <NeedButton
                  action={step.action}
                  variant="outline"
                  size="sm"
                  className="mt-2.5"
                />
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
