import type { Day } from "@/texts/day"
import { day } from "@/texts/en/words"

/** The frame of the Club area, and the invite link, which the overview and the people both offer. */
export const club = {
  /** Names the strip of tabs for screen readers. */
  sections: "Club pages",
  forbidden: "The club pages are for club admins and show admins.",

  inviteLink: {
    copy: "Copy the invite link",
    works: ({ until }: { until: Day }) =>
      `Anyone who opens this link and signs in can join the club. It works until ${day(until)}.`,
    /** There is a link, but the browser refused to copy it. */
    notCopied:
      "The invite link is ready, but this browser couldn't copy it. Copy it under Club, People.",
    notReady: "Couldn't create the invite link. Try again.",
  },
}
