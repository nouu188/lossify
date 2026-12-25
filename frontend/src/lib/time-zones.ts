import { DEFAULT_TIMEZONE } from "@/contracts/constants"
import type { Language } from "@/contracts/language"
import { normalizeText } from "@/contracts/logic"
import type { Texts } from "@/texts"

export interface TimeZoneOption {
  /** "Asia/Ho_Chi_Minh" */
  zone: string
  /** "Ho Chi Minh City" */
  city: string
  /** "Vietnam time, GMT+7" */
  detail: string
  /** What else people may type to find it. */
  also: string
  /** "GMT+7" */
  offset: string
}

/** Browsers still know these places by the names they had before. */
const RENAMED: Record<string, string> = {
  "Africa/Asmera": "Africa/Asmara",
  "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
  "America/Catamarca": "America/Argentina/Catamarca",
  "America/Coral_Harbour": "America/Atikokan",
  "America/Cordoba": "America/Argentina/Cordoba",
  "America/Godthab": "America/Nuuk",
  "America/Indianapolis": "America/Indiana/Indianapolis",
  "America/Jujuy": "America/Argentina/Jujuy",
  "America/Louisville": "America/Kentucky/Louisville",
  "America/Mendoza": "America/Argentina/Mendoza",
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Atlantic/Faeroe": "Atlantic/Faroe",
  "Europe/Kiev": "Europe/Kyiv",
  "Pacific/Enderbury": "Pacific/Kanton",
  "Pacific/Ponape": "Pacific/Pohnpei",
  "Pacific/Truk": "Pacific/Chuuk",
}

/** The city goes by another name than the one in its zone. */
const CITIES: Record<string, keyof Texts["shared"]["timeZone"]["cities"]> = {
  "Asia/Ho_Chi_Minh": "hcm",
}

/** The list has one city for a whole country. People look for their own. */
const ALSO: Record<string, string> = {
  "Asia/Ho_Chi_Minh":
    // eslint-disable-next-line texts/no-untranslated -- to search in, never shown
    "Viet Nam Hanoi Ha Noi Saigon Sai Gon Da Nang Hue Can Tho Hai Phong",
}

const nameNow = (
  zone: string,
  timeZoneName: Intl.DateTimeFormatOptions["timeZoneName"],
  language: Language = "en"
) =>
  new Intl.DateTimeFormat(language, { timeZone: zone, timeZoneName })
    .formatToParts()
    .find((part) => part.type === "timeZoneName")?.value ?? ""

/** The English name, from the browser: "Vietnam time"; "Eastern Time", where the short form is only letters. */
function timeName(zone: string): string {
  const short = nameNow(zone, "shortGeneric")
  return short.endsWith(" Time")
    ? // eslint-disable-next-line texts/no-untranslated -- only the case of the T changes
      `${short.slice(0, -5)} time`
    : nameNow(zone, "longGeneric")
}

export function describeZone(t: Texts, zone: string): TimeZoneOption {
  const { cities, detail } = t.shared.timeZone
  const time = timeName(zone)
  const offset = nameNow(zone, "shortOffset")
  return {
    zone,
    city:
      zone in CITIES
        ? cities[CITIES[zone]]
        : (zone.split("/").pop()?.replaceAll("_", " ") ?? zone),
    detail: detail({ time, offset }),
    // "Giờ Nhật Bản": people who write Vietnamese look for "Nhật Bản", not for Japan.
    also: `${zone} ${time} ${nameNow(zone, "shortGeneric", "vi")} ${ALSO[zone] ?? ""}`,
    offset,
  }
}

/** Where this device says it is. Vietnam when it does not tell. */
export function deviceTimeZone(): string {
  const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone
  if (!zone || !/^UTC$|^(?!Etc\/)[A-Za-z_]+\//.test(zone))
    return DEFAULT_TIMEZONE
  // Windows has one entry for "Bangkok, Hanoi, Jakarta", and some computers in Vietnam make Bangkok of it.
  if (
    zone === "Asia/Bangkok" &&
    navigator.languages.some((language) => /^vi\b/.test(language))
  )
    return "Asia/Ho_Chi_Minh"
  return RENAMED[zone] ?? zone
}

/** Every zone this browser knows, by city. It takes a moment on a slow phone: work it out once for a language. */
export const allTimeZones = (t: Texts): TimeZoneOption[] =>
  [
    ...new Set(
      Intl.supportedValuesOf("timeZone").map((zone) => RENAMED[zone] ?? zone)
    ),
  ]
    .map((zone) => describeZone(t, zone))
    .sort((a, b) => a.city.localeCompare(b.city, "en"))

/** "GMT+7" and "GMT-7" would be the same without their sign. */
const searchable = (text: string) =>
  normalizeText(
    text.replace(/([+-])(?=\d)/g, (sign) =>
      sign === "+" ? " plus " : " minus "
    )
  )

/** Finds a zone by city, country, name of the time or offset. Accents are optional. */
export function searchTimeZones(
  options: TimeZoneOption[],
  search: string
): TimeZoneOption[] {
  const words = searchable(search).split(" ").filter(Boolean)
  if (words.length === 0) return options
  const found = options.filter(({ city, detail, also }) => {
    const text = ` ${searchable(`${city} ${detail} ${also}`)}`
    return words.every((word) => text.includes(` ${word}`))
  })
  // "Paris" the city before a place that only shares its time.
  const first = ({ city }: TimeZoneOption) =>
    normalizeText(city).startsWith(words.join(" ")) ? 0 : 1
  return found.sort((a, b) => first(a) - first(b))
}
