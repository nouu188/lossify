import type { BackstageDto, BackstagePictureDto } from "@/contracts/api"
import { NOW } from "@/lib/overview.fixture"

const MINUTE = 60_000

/** Taken so many minutes ago, and there at once. */
export const aPicture = (
  id: string,
  minutesAgo: number,
  more: Partial<BackstagePictureDto> = {}
): BackstagePictureDto => {
  const at = new Date(NOW - minutesAgo * MINUTE).toISOString()
  return {
    id,
    by: "Minh An",
    note: "",
    width: 1080,
    height: 1440,
    takenAt: at,
    addedAt: at,
    isKept: false,
    ...more,
  }
}

/** A show without any, and nobody may add one. */
export const noBackstage: BackstageDto = {
  pictures: [],
  names: {},
  mayAdd: false,
  wantsStage: false,
  endsAt: new Date(NOW + 50 * 24 * 60 * MINUTE).toISOString(),
  keptUntil: "2029-01-14T12:00:00.000Z",
  before: null,
  paused: null,
}

const DAY = 24 * 60
export const theirs = (
  more: Partial<BackstageDto> = {}
): Partial<BackstageDto> => ({
  mayAdd: true,
  names: { "Minh An": "Minh An", me: "Me" },
  pictures: [
    aPicture("old", 3 * DAY, { note: "Bàn mixer" }),
    aPicture("mine", 50, { by: "me" }),
    aPicture("one", 40),
    aPicture("two", 30),
  ],
  ...more,
})
