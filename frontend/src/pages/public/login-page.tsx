import { ShieldCheck, UserRound } from "lucide-react"
import { useNavigate } from "react-router-dom"

import { useAppDispatch } from "@/app/hooks"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { SpectrumRail } from "@/components/shared/spectrum-rail"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { startMockSession } from "@/features/session/session-slice"

export function LoginPage() {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()

  function continueAs(role: "member" | "admin") {
    dispatch(
      startMockSession({
        userId: role === "admin" ? "member-anh" : "member-minh-an",
        role,
      })
    )
    void navigate("/app/spaces")
  }

  return (
    <section className="flex min-h-svh items-center justify-center px-4 py-24">
      <Card className="motion-rise w-full max-w-md">
        <SpectrumRail bars={28} />
        <CardHeader>
          <Badge variant="brand" className="mb-2">
            Lossless workspace
          </Badge>
          <CardTitle className="text-2xl">Choose a preview role</CardTitle>
          <CardDescription>
            Both roles use the same sample data. You can switch at any time from
            the sidebar.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          <Button size="lg" onClick={() => continueAs("member")}>
            <UserRound data-icon="inline-start" />
            Continue as member
          </Button>
          <Button
            size="lg"
            variant="outline"
            onClick={() => continueAs("admin")}
          >
            <ShieldCheck data-icon="inline-start" />
            Continue as admin
          </Button>
        </CardContent>
      </Card>
    </section>
  )
}
