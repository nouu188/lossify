import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import { useDevLoginMutation } from "@/app/api/endpoints/auth"
import { PendingButton } from "@/components/shared/pending-button"
import { FieldError } from "@/components/states/field-error"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { devLoginSchema, type DevLoginInput } from "@/contracts/api"
import { why } from "@/contracts/problems"
import { isApiError } from "@/lib/problem"
import { useTexts } from "@/texts"

const DEMO_EMAILS = [
  "president@lossify.local",
  "coordinator@lossify.local",
  "member@lossify.local",
  "newcomer@lossify.local",
  "invitee@lossify.local",
]

/** Email and code for local runs, where Google sign-in isn't set up. */
export function DevSignIn({
  isIn,
  onTry,
  onFailed,
}: {
  /** It worked, and the next page is on its way. */
  isIn: boolean
  /** What was said about the last try is over. */
  onTry: () => void
  onFailed: (error: unknown) => void
}) {
  const { signIn } = useTexts()
  const t = signIn.dev
  const [devLogin, { isLoading }] = useDevLoginMutation()
  const form = useForm<DevLoginInput>({
    resolver: zodResolver(devLoginSchema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: { email: "", code: "" },
  })
  const { email, code } = form.formState.errors

  const onSubmit = form.handleSubmit(async (values) => {
    onTry()
    try {
      await devLogin(values).unwrap()
    } catch (error) {
      if (
        isApiError(error) &&
        error.problem?.code === "auth/invalid-credential"
      ) {
        form.setError("code", {
          type: "server",
          message: why("sign-in/wrong-code"),
        })
        return
      }
      onFailed(error)
    }
  })

  return (
    <section>
      <h2 className="font-semibold">{t.title}</h2>
      <p className="text-sm text-pretty text-muted-foreground">{t.lead}</p>
      <form className="mt-4 grid gap-4" onSubmit={onSubmit} noValidate>
        <div className="grid gap-2">
          <Label htmlFor="dev-email">{t.email}</Label>
          <Input
            id="dev-email"
            type="email"
            autoComplete="username"
            inputMode="email"
            list="demo-emails"
            aria-invalid={email ? true : undefined}
            aria-describedby={email ? "dev-email-error" : undefined}
            {...form.register("email")}
          />
          <datalist id="demo-emails">
            {DEMO_EMAILS.map((address) => (
              <option key={address} value={address} />
            ))}
          </datalist>
          <FieldError id="dev-email-error" message={email?.message} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="dev-code">{t.code}</Label>
          <Input
            id="dev-code"
            type="password"
            autoComplete="current-password"
            aria-invalid={code ? true : undefined}
            aria-describedby={code ? "dev-code-error" : undefined}
            {...form.register("code")}
          />
          <FieldError id="dev-code-error" message={code?.message} />
        </div>
        <PendingButton
          type="submit"
          size="lg"
          pending={isLoading || isIn}
          pendingLabel={signIn.signingIn}
        >
          {t.submit}
        </PendingButton>
      </form>
    </section>
  )
}
