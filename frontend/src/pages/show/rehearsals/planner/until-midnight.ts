import { minutesBetweenHm } from "@/lib/clock"

export const untilMidnight = (start: string) => minutesBetweenHm(start, "24:00")
