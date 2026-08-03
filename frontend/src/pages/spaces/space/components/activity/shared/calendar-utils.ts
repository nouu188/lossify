import "temporal-polyfill/global"

export const PRODUCT_TIME_ZONE = "Asia/Ho_Chi_Minh"

export function toCalendarDate(value: string) {
  return Temporal.ZonedDateTime.from(`${value}[${PRODUCT_TIME_ZONE}]`)
}

/** `YYYY-MM-DD` today in the product timezone, for date input defaults. */
export function todayInProductTimeZone() {
  return Temporal.Now.plainDateISO(PRODUCT_TIME_ZONE).toString()
}
