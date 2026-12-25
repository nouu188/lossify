import { backstage } from "@/texts/en/core/backstage"
import { common } from "@/texts/en/core/common"
import { copied } from "@/texts/en/core/copied"
import { dates } from "@/texts/en/core/dates"
import { fields } from "@/texts/en/core/fields"
import { frame } from "@/texts/en/core/frame"
import { freeTime } from "@/texts/en/core/free-time"
import { home } from "@/texts/en/core/home"
import { invitations } from "@/texts/en/core/invitations"
import { language } from "@/texts/en/core/language"
import { me } from "@/texts/en/core/me"
import { music } from "@/texts/en/core/music"
import { needs } from "@/texts/en/core/needs"
import { privacy } from "@/texts/en/core/privacy"
import { problems } from "@/texts/en/core/problems"
import { shared } from "@/texts/en/core/shared"
import { shows } from "@/texts/en/core/shows"
import { signIn } from "@/texts/en/core/sign-in"
import { start } from "@/texts/en/core/start"
import { units } from "@/texts/en/core/units"
import { welcome } from "@/texts/en/core/welcome"

const texts = {
  common,
  dates,
  fields,
  units,
  language,
  problems,
  shared,
  needs,
  copied,
  music,
  signIn,
  start,
  welcome,
  invitations,
  me,
  privacy,
  freeTime,
  frame,
  home,
  shows,
  backstage,
}

export type CoreTexts = typeof texts
export default texts
