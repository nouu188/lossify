import { ShieldCheck, UserRound } from "lucide-react"
import { useNavigate } from "react-router-dom"

import { useAppDispatch } from "@/app/hooks"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
      <Card className="w-full max-w-md">
        <CardHeader>
          <Badge variant="outline" className="mb-2">
            Lossless workspace
          </Badge>
          <CardTitle className="text-2xl">Choose a preview role</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <Button size="lg" onClick={() => continueAs("member")}>
            <UserRound data-icon="inline-start" />
            Continue as Member
          </Button>
          <Button
            size="lg"
            variant="outline"
            onClick={() => continueAs("admin")}
          >
            <ShieldCheck data-icon="inline-start" />
            Continue as Admin
          </Button>
        </CardContent>
      </Card>
    </section>
  )
}
