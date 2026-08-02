import "temporal-polyfill/global"

export function toCalendarDate(value: string) {
  return Temporal.ZonedDateTime.from(`${value}[Asia/Ho_Chi_Minh]`)
}
