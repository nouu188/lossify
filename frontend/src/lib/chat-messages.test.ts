import { describe, expect, it } from "vitest"

import { chatLinks } from "@/lib/chat-links"
import {
  buildAnswerReminder,
  buildAnswersReminder,
  buildAvailabilityReminder,
  buildCancellation,
  buildCastMessage,
  buildFreeTimeReminder,
  buildGearMessage,
  buildGearReminder,
  buildInvite,
  buildEditorMessage,
  buildInviteRequest,
  buildPersonReminder,
  buildPartsReminder,
  buildBackstageMessage,
  buildPicturesMessage,
  buildRehearsalMessage,
  buildRemovalRequest,
  buildSetlistText,
  buildSortDone,
  buildSortRequest,
  buildWelcome,
  type GearMessageShow,
} from "@/lib/chat-messages"
import { dayOfYmd } from "@/lib/month-grid"
import { vi } from "@/test/languages"
import { en } from "@/test/setup-texts"
import type { Texts } from "@/texts"
import type { When } from "@/texts/day"

const t = en.core
const LINK = "https://lossify.example/app/shows/1/rehearsals"
const on = (weekday: number, day: number, time = "19:00–21:00"): When => ({
  day: { weekday, day, month: 12, year: 2026 },
  time,
})

const rehearsal = {
  showName: "Tình Ca Tình Ta",
  when: on(4, 3),
  location: "Phòng CLB",
  songs: ["Tình Cờ", "Phố Không Em"],
  wholeCast: false,
  called: ["Minh An", "Lan", "Duy"],
  link: LINK,
}

describe("buildRehearsalMessage", () => {
  it("says when, where, what, who, and where to answer", () => {
    expect(buildRehearsalMessage(t, rehearsal)).toBe(
      [
        "Rehearsal: Tình Ca Tình Ta",
        "Thu 3 Dec, 19:00–21:00, Phòng CLB",
        "Songs in order: Tình Cờ, Phố Không Em",
        "Who's needed: Minh An, Lan, Duy",
        `Can you come? Answer here: ${LINK}`,
      ].join("\n")
    )
  })

  it("puts the new time first when a rehearsal moved", () => {
    expect(
      buildRehearsalMessage(t, {
        ...rehearsal,
        location: "Room B",
        previous: { when: on(2, 1), location: "Phòng CLB" },
      })
    ).toBe(
      [
        "Rehearsal moved: Tình Ca Tình Ta",
        "New: Thu 3 Dec, 19:00–21:00, Room B",
        "Old: Tue 1 Dec, 19:00–21:00, Phòng CLB",
        "Songs in order: Tình Cờ, Phố Không Em",
        "Who's needed: Minh An, Lan, Duy",
        `Can you still come? Answer here: ${LINK}`,
      ].join("\n")
    )
  })

  it("tells people they are off when it is cancelled, without a link", () => {
    expect(buildCancellation(t, rehearsal)).toBe(
      [
        "Rehearsal cancelled: Tình Ca Tình Ta",
        "Thu 3 Dec, 19:00–21:00, Phòng CLB",
        "No need to come: Minh An, Lan, Duy",
      ].join("\n")
    )
  })

  it("names the whole cast instead of songs and people, and keeps the note", () => {
    expect(
      buildRehearsalMessage(t, {
        ...rehearsal,
        songs: [],
        wholeCast: true,
        note: "Run-through",
      })
    ).toBe(
      [
        "Rehearsal: Tình Ca Tình Ta",
        "Thu 3 Dec, 19:00–21:00, Phòng CLB",
        "Run-through",
        "Who's needed: everyone in the show",
        `Can you come? Answer here: ${LINK}`,
      ].join("\n")
    )
  })
})

describe("reminders", () => {
  it("asks for parts, by name", () => {
    expect(buildPartsReminder(t, { names: ["An", "Linh"], link: LINK })).toBe(
      `Hi everyone. What do you sing or play? Still waiting for An and Linh. Add it here, so we know who can do each part: ${LINK}`
    )
  })

  it("asks people who have not answered, a group by their full names", () => {
    expect(
      buildAnswerReminder(t, {
        names: ["Minh An", "Lan"],
        showName: "Tình Ca Tình Ta",
        when: rehearsal.when,
        link: LINK,
      })
    ).toBe(
      `Hi everyone. There's a Tình Ca Tình Ta rehearsal on Thu 3 Dec, 19:00–21:00. Can you come? Still waiting for Minh An and Lan. Answer here: ${LINK}`
    )
  })

  it("greets one person by their given name", () => {
    expect(
      buildAnswerReminder(t, {
        names: ["Chu Lê Đức Anh"],
        showName: "Tình Ca Tình Ta",
        when: rehearsal.when,
        link: LINK,
      })
    ).toBe(
      `Hi Anh. There's a Tình Ca Tình Ta rehearsal on Thu 3 Dec, 19:00–21:00. Can you come? Answer here: ${LINK}`
    )
  })

  it("asks people without free time to mark some", () => {
    expect(
      buildAvailabilityReminder(t, {
        names: ["Minh An", "Lan"],
        shows: ["Tình Ca Tình Ta"],
        link: LINK,
      })
    ).toBe(
      `Hi everyone. Can you mark when you're free, so we can plan rehearsals for Tình Ca Tình Ta? Still waiting for Minh An and Lan. Mark it here: ${LINK}`
    )
  })

  it("names the week that is meant, which need not be one of the next two", () => {
    const text = (texts: Texts, ...names: string[]) =>
      buildAvailabilityReminder(texts, {
        names,
        shows: ["Tình Ca Tình Ta"],
        week: { first: dayOfYmd("2027-01-04"), last: dayOfYmd("2027-01-10") },
        link: LINK,
      })
    expect(text(t, "Minh An")).toBe(
      `Hi An. Can you mark when you're free on 4–10 Jan, so we can plan rehearsals for Tình Ca Tình Ta? Mark it here: ${LINK}`
    )
    expect(text(t, "Minh An", "Lan")).toBe(
      `Hi everyone. Can you mark when you're free on 4–10 Jan, so we can plan rehearsals for Tình Ca Tình Ta? Still waiting for Minh An and Lan. Mark it here: ${LINK}`
    )
    expect(text(vi.core, "Minh An")).toBe(
      `An điền giờ rảnh tuần 4–10/1 ở đây để xếp lịch tập Tình Ca Tình Ta nhé: ${LINK}`
    )
    expect(text(vi.core, "Minh An", "Lan")).toBe(
      `Để xếp lịch tập Tình Ca Tình Ta, còn thiếu giờ rảnh tuần 4–10/1 của Minh An và Lan. Điền ở đây nhé: ${LINK}`
    )
  })

  it("speaks to everybody instead of naming all of them, or more than twelve", () => {
    const text = (texts: Texts, names: string[] | null, shows: string[]) =>
      buildAvailabilityReminder(texts, {
        names,
        shows,
        week: { first: dayOfYmd("2027-01-04"), last: dayOfYmd("2027-01-10") },
        link: LINK,
      })
    expect(text(t, null, ["Tình Ca"])).toBe(
      `Hi everyone. Can you mark when you're free on 4–10 Jan, so we can plan rehearsals for Tình Ca? Mark it here: ${LINK}`
    )
    expect(text(vi.core, null, ["Tình Ca"])).toBe(
      `Mọi người điền giờ rảnh tuần 4–10/1 ở đây để xếp lịch tập Tình Ca nhé: ${LINK}`
    )
    const crowd = (size: number) =>
      text(
        vi.core,
        Array.from({ length: size }, (_, i) => `P${i}`),
        ["A", "B", "C"]
      )
    expect(crowd(12)).toContain("P10 và P11")
    expect(crowd(13)).toBe(
      `Mọi người điền giờ rảnh tuần 4–10/1 ở đây để xếp lịch tập cho các chương trình sắp tới nhé: ${LINK}`
    )
  })
})

describe("buildCastMessage", () => {
  const quaLau = {
    title: "Quá Lâu",
    parts: ["Drums"],
    tone: "G",
    toneChange: null,
  }
  const show = { showName: "Tình Ca Tình Ta", link: LINK }

  it("names every part, song and key", () => {
    expect(
      buildCastMessage(t, {
        ...show,
        people: [
          {
            name: "Minh An",
            songs: [
              quaLau,
              { title: "Tình Cờ", parts: ["Bass"], tone: "C", toneChange: "D" },
            ],
          },
        ],
      })
    ).toBe(
      `Hi An. Your parts in Tình Ca Tình Ta: Drums in “Quá Lâu” (key G) and Bass in “Tình Cờ” (key C → D). Songs and recordings: ${LINK}`
    )
  })

  it("leaves out a key nobody has set, and joins two parts in one song", () => {
    expect(
      buildCastMessage(t, {
        ...show,
        people: [
          {
            name: "Minh An",
            songs: [{ ...quaLau, parts: ["Vocals", "Cajon"], tone: null }],
          },
        ],
      })
    ).toBe(
      `Hi An. Your parts in Tình Ca Tình Ta: Vocals and Cajon in “Quá Lâu”. Songs and recordings: ${LINK}`
    )
  })

  it("tells several people at once, each on a line of their own", () => {
    expect(
      buildCastMessage(t, {
        ...show,
        people: [
          { name: "Minh An", songs: [quaLau] },
          { name: "Hà Thu", songs: [{ ...quaLau, parts: ["Bass"] }] },
        ],
      })
    ).toBe(
      [
        "Hi everyone. New parts in Tình Ca Tình Ta:",
        "Minh An: Drums in “Quá Lâu” (key G)",
        "Hà Thu: Bass in “Quá Lâu” (key G)",
        `Songs and recordings: ${LINK}`,
      ].join("\n")
    )
  })
})

describe("buildPersonReminder", () => {
  const owes = {
    name: "Minh An",
    showName: "Tình Ca Tình Ta",
    rehearsals: [on(5, 25), on(0, 27, "18:30–20:30")],
    freeTime: true,
    link: LINK,
  }

  it("asks for everything one person owes in one text", () => {
    expect(buildPersonReminder(t, owes)).toBe(
      `Hi An. Can you come to the Tình Ca Tình Ta rehearsals on Fri 25 Dec, 19:00–21:00 and Sun 27 Dec, 18:30–20:30? Please also mark when you're free. Answer here: ${LINK}`
    )
  })

  it("leaves out what is not owed", () => {
    expect(
      buildPersonReminder(t, {
        ...owes,
        rehearsals: owes.rehearsals.slice(0, 1),
        freeTime: false,
      })
    ).toBe(
      `Hi An. There's a Tình Ca Tình Ta rehearsal on Fri 25 Dec, 19:00–21:00. Can you come? Answer here: ${LINK}`
    )
    expect(buildPersonReminder(t, { ...owes, rehearsals: [] })).toBe(
      `Hi An. Can you mark when you're free, so we can plan rehearsals for Tình Ca Tình Ta? Mark it here: ${LINK}`
    )
  })
})

describe("buildAnswersReminder", () => {
  const friday = {
    when: on(5, 25),
    names: ["Minh An", "Hà Thu"],
  }
  const show = { showName: "Tình Ca Tình Ta", link: LINK }

  it("lists the missing names under each rehearsal", () => {
    expect(
      buildAnswersReminder(t, {
        ...show,
        rehearsals: [
          friday,
          { when: on(0, 27, "18:30–20:30"), names: ["Lan"] },
        ],
      })
    ).toBe(
      [
        "Hi everyone. Can you come to the Tình Ca Tình Ta rehearsals? Still waiting for:",
        "Fri 25 Dec, 19:00–21:00: Minh An, Hà Thu",
        "Sun 27 Dec, 18:30–20:30: Lan",
        `Answer here: ${LINK}`,
      ].join("\n")
    )
  })

  it("is the usual reminder for a single one", () => {
    expect(buildAnswersReminder(t, { ...show, rehearsals: [friday] })).toBe(
      buildAnswerReminder(t, { ...show, ...friday })
    )
  })
})

describe("for newcomers", () => {
  it("welcomes people to a show", () => {
    const show = {
      showName: "Tình Ca Tình Ta",
      day: { weekday: 3, day: 13, month: 1, year: 2027 },
      link: LINK,
    }
    expect(buildWelcome(t, { ...show, names: ["Minh An", "Hà Thu"] })).toBe(
      `Hi Minh An and Hà Thu. You're now in Tình Ca Tình Ta, which is on Wed 13 Jan. Tell us what you sing or play and when you're free: ${LINK}`
    )
    expect(buildWelcome(t, { ...show, names: ["Minh An"] })).toBe(
      `Hi An. You're now in Tình Ca Tình Ta, which is on Wed 13 Jan. Tell us what you sing or play and when you're free: ${LINK}`
    )
  })

  it("invites somebody into the club and says what for", () => {
    const invite = {
      clubName: "Lossless Music Club",
      showName: "Tình Ca Tình Ta",
      link: LINK,
    }
    expect(buildInvite(t, { ...invite, newcomer: "Khoa" })).toBe(
      `Hi Khoa. Join Lossless Music Club here, then we can add you to Tình Ca Tình Ta: ${LINK}`
    )
    expect(buildInvite(t, { ...invite, newcomer: "" })).toBe(
      `Join Lossless Music Club here, then we can add you to Tình Ca Tình Ta: ${LINK}`
    )
  })

  it("asks a club admin for the invite link", () => {
    const request = { admins: ["Chu Lê Đức Anh"], showName: "Tình Ca Tình Ta" }
    expect(buildInviteRequest(t, { ...request, newcomer: "Khoa" })).toBe(
      "Hi Anh. Could you send Khoa the club's invite link? They're joining Tình Ca Tình Ta."
    )
    expect(buildInviteRequest(t, { ...request, newcomer: "" })).toBe(
      "Hi Anh. Could you send me the club's invite link? Someone new is joining Tình Ca Tình Ta."
    )
    expect(
      buildInviteRequest(t, {
        ...request,
        admins: ["Chu Lê Đức Anh", "Bùi Minh Phúc"],
        newcomer: "Khoa",
      })
    ).toBe(
      "Could Chu Lê Đức Anh or Bùi Minh Phúc send Khoa the club's invite link? They're joining Tình Ca Tình Ta."
    )
  })
})

describe("buildSetlistText", () => {
  it("builds the setlist with continuous numbering and performers", () => {
    expect(
      buildSetlistText(t, {
        showName: "Tình Ca Tình Ta",
        day: on(0, 20).day,
        time: "19:30",
        venue: "Hội trường A",
        sections: [
          {
            name: "Demo",
            songs: [
              {
                title: "Tình Cờ",
                artist: "",
                tone: "C",
                toneChange: "D",
                tempo: 92,
                meter: "6/8",
                parts: [
                  { name: "Vocals", people: ["An", "Lan"] },
                  { name: "Guitar", people: ["Minh"] },
                  { name: "Bass", people: [] },
                ],
              },
              {
                title: "Quá Lâu",
                artist: "Vũ.",
                tone: "G",
                toneChange: null,
                tempo: null,
                meter: null,
                parts: [{ name: "Vocals", people: ["Hà Thu"] }],
              },
            ],
          },
          {
            name: "Mixing",
            songs: [
              {
                title: "Giữa Hòa Bình",
                artist: "",
                tone: null,
                toneChange: null,
                tempo: 76,
                meter: null,
                parts: [],
              },
            ],
          },
        ],
      })
    ).toBe(
      [
        "Tình Ca Tình Ta, Sun 20 Dec 2026, 19:30, Hội trường A",
        "",
        "Demo",
        "1. Tình Cờ, key C → D, 92 BPM, 6/8",
        "   Vocals: An, Lan; Guitar: Minh",
        "2. Quá Lâu (Vũ.), key G",
        "   Vocals: Hà Thu",
        "",
        "Mixing",
        "3. Giữa Hòa Bình, 76 BPM",
      ].join("\n")
    )
  })
})

describe("in Vietnamese", () => {
  /** The space inside a date or a number does not break. That is for texts.test.ts, not for the eye. */
  const plain = (text: string) => text.replaceAll("\u00a0", " ")
  const about = { showName: "Tình Ca Tình Ta", link: LINK }

  it("announces a rehearsal", () => {
    expect(plain(buildRehearsalMessage(vi.core, rehearsal))).toBe(
      [
        "Buổi tập: Tình Ca Tình Ta",
        "Thứ Năm 3/12, 19:00–21:00, Phòng CLB",
        "Thứ tự bài: Tình Cờ, Phố Không Em",
        "Người tập: Minh An, Lan, Duy",
        `Mọi người đến được không? Trả lời ở đây nhé: ${LINK}`,
      ].join("\n")
    )
  })

  it("speaks to the only one who is called by the given name", () => {
    const text = buildRehearsalMessage(vi.core, {
      ...rehearsal,
      called: ["Chu Lê Đức Anh"],
    })
    expect(text).toContain("Người tập: Chu Lê Đức Anh")
    expect(text).toContain("Anh đến được không? Trả lời ở đây nhé:")
  })

  it("says what is new: the time, the place, or both", () => {
    const text = (when: When, location: string) =>
      plain(
        buildRehearsalMessage(vi.core, {
          ...rehearsal,
          previous: { when, location },
        })
      ).split("\n")
    expect(text(on(2, 1), "Phòng CLB").slice(0, 3)).toEqual([
      "Dời buổi tập: Tình Ca Tình Ta",
      "Lịch mới: thứ Năm 3/12, 19:00–21:00, Phòng CLB",
      "Lịch cũ: thứ Ba 1/12, 19:00–21:00",
    ])
    expect(text(on(2, 1), "Phòng B")[2]).toBe(
      "Lịch cũ: thứ Ba 1/12, 19:00–21:00, Phòng B"
    )
    expect(text(rehearsal.when, "Phòng B").slice(0, 4)).toEqual([
      "Đổi địa điểm buổi tập: Tình Ca Tình Ta",
      "Thứ Năm 3/12, 19:00–21:00",
      "Địa điểm mới: Phòng CLB",
      "Địa điểm cũ: Phòng B",
    ])
  })

  it("tells everybody that a rehearsal is off", () => {
    const end = (input: typeof rehearsal) =>
      buildCancellation(vi.core, input).split("\n").slice(2)
    expect(end(rehearsal)).toEqual([
      "Người tập: Minh An, Lan, Duy",
      "Buổi này mọi người nghỉ nhé.",
    ])
    expect(end({ ...rehearsal, called: ["Minh An"] })).toEqual([
      "Buổi này An nghỉ nhé.",
    ])
    expect(end({ ...rehearsal, wholeCast: true })).toEqual([
      "Buổi này mọi người nghỉ nhé.",
    ])
  })

  it("asks for answers, of one person, of several, and for several rehearsals", () => {
    const friday = { when: on(5, 25), names: ["Minh An"] }
    const sunday = { when: on(0, 27, "18:30–20:30"), names: ["Hà Thu", "Lan"] }
    const answers = (...rehearsals: (typeof friday)[]) =>
      plain(buildAnswersReminder(vi.core, { ...about, rehearsals }))
    expect(answers(friday)).toBe(
      `Thứ Sáu 25/12, 19:00–21:00 có buổi tập Tình Ca Tình Ta. An đến được không? Trả lời ở đây nhé: ${LINK}`
    )
    expect(answers(sunday)).toBe(
      `Chủ nhật 27/12, 18:30–20:30 có buổi tập Tình Ca Tình Ta. Còn Hà Thu và Lan chưa trả lời. Mọi người đến được hay không thì báo ở đây nhé: ${LINK}`
    )
    expect(answers(friday, sunday)).toBe(
      [
        "Chưa trả lời lịch tập Tình Ca Tình Ta:",
        "Thứ Sáu 25/12, 19:00–21:00 còn Minh An",
        "Chủ nhật 27/12, 18:30–20:30 còn Hà Thu và Lan",
        `Mọi người đến được buổi nào thì báo ở đây nhé: ${LINK}`,
      ].join("\n")
    )
  })

  it("asks one person for everything they owe", () => {
    const text = (rehearsals: When[], freeTime: boolean) =>
      plain(
        buildPersonReminder(vi.core, {
          ...about,
          name: "Minh An",
          rehearsals,
          freeTime,
        })
      )
    expect(text([on(5, 25)], true)).toBe(
      `Thứ Sáu 25/12, 19:00–21:00 có buổi tập Tình Ca Tình Ta. An đến được không? Trả lời và điền luôn giờ rảnh ở đây nhé: ${LINK}`
    )
    expect(text([on(5, 25), on(0, 27)], false)).toBe(
      [
        "Lịch tập Tình Ca Tình Ta:",
        "Thứ Sáu 25/12, 19:00–21:00",
        "Chủ nhật 27/12, 19:00–21:00",
        `An đến được buổi nào? Trả lời ở đây nhé: ${LINK}`,
      ].join("\n")
    )
    expect(text([], true)).toBe(
      `An điền giờ rảnh ở đây để xếp lịch tập Tình Ca Tình Ta nhé: ${LINK}`
    )
  })

  it("asks for free time, however many shows it is for", () => {
    const text = (shows: string[]) =>
      buildAvailabilityReminder(vi.core, {
        names: ["Minh An", "Lan"],
        shows,
        link: LINK,
      })
    expect(text(["Đêm Hội"])).toBe(
      `Để xếp lịch tập Đêm Hội, còn thiếu giờ rảnh của Minh An và Lan. Điền ở đây nhé: ${LINK}`
    )
    expect(text(["A", "B"])).toContain("xếp lịch tập A và B, còn thiếu")
    expect(text(["A", "B", "C"])).toContain(
      "xếp lịch tập cho các chương trình sắp tới, còn thiếu"
    )
    expect(plain(buildFreeTimeReminder(vi.core, LINK))).toBe(
      `Mọi người điền giờ rảnh 2 tuần tới ở đây để xếp lịch tập nhé: ${LINK}`
    )
  })

  it("says who plays what", () => {
    const quaLau = {
      title: "Quá Lâu",
      parts: ["Trống"],
      tone: "G",
      toneChange: null,
    }
    const minhAn = {
      name: "Minh An",
      songs: [
        quaLau,
        {
          title: "Tình Cờ",
          parts: ["Bass", "Cajon"],
          tone: "C",
          toneChange: "D",
        },
      ],
    }
    const text = (...people: (typeof minhAn)[]) =>
      buildCastMessage(vi.core, { ...about, people })
    expect(text({ ...minhAn, songs: [quaLau] })).toBe(
      `Trong Tình Ca Tình Ta, An nhận Trống bài “Quá Lâu” (tông G) nhé. Xem bài và nghe bản thu ở đây: ${LINK}`
    )
    expect(text(minhAn)).toBe(
      [
        "Trong Tình Ca Tình Ta, An nhận:",
        "Quá Lâu: Trống, tông G",
        "Tình Cờ: Bass và Cajon, tông C → D",
        `Xem bài và nghe bản thu ở đây nhé: ${LINK}`,
      ].join("\n")
    )
    expect(text(minhAn, { name: "Hà Thu", songs: [quaLau] })).toBe(
      [
        "Phân công mới trong Tình Ca Tình Ta:",
        "Minh An: Trống bài “Quá Lâu” (tông G); Bass và Cajon bài “Tình Cờ” (tông C → D)",
        "Hà Thu: Trống bài “Quá Lâu” (tông G)",
        `Xem bài và nghe bản thu ở đây nhé: ${LINK}`,
      ].join("\n")
    )
  })
})

describe("buildPicturesMessage", () => {
  const link = chatLinks.pictures("s", "a")
  const about = (album: { name: string | null; pictures: number | null }) => ({
    showName: "Tình Ca",
    album,
    link,
  })

  it("leads to the album and says how many there are", () => {
    expect(link).toMatch(/^http.*\/app\/shows\/s\/pictures\?album=a$/)
    expect(chatLinks.pictures("s")).toMatch(/\/app\/shows\/s\/pictures$/)
    expect(
      buildPicturesMessage(vi.core, about({ name: "Poster", pictures: 3 }))
    ).toBe(`Ảnh mới: Tình Ca\nPoster, 3\u00a0ảnh\nXem ở đây nhé: ${link}`)
  })

  it("leaves out what nobody knows", () => {
    const words = (name: string | null, pictures: number | null) =>
      buildPicturesMessage(vi.core, about({ name, pictures })).split("\n")
    expect(words("Đêm diễn", null)[1]).toBe("Đêm diễn")
    expect(words(null, 12)).toHaveLength(2)
    expect(
      buildPicturesMessage(vi.core, { showName: "Tình Ca", album: null, link })
    ).toBe(`Ảnh mới: Tình Ca\nXem ở đây nhé: ${link}`)
  })
})

describe("things to bring", () => {
  const plain = (text: string) => text.replaceAll("\u00a0", " ")
  const day = { weekday: 4, day: 14, month: 1, year: 2027 }
  const about = {
    showName: "Tình Ca Tình Ta",
    day,
    time: "19:30",
    venue: "Hội trường A",
    by: { time: "16:00", day: null },
    link: LINK,
  } satisfies GearMessageShow
  type Things = Parameters<typeof buildGearMessage>[2]
  const thing = (name: string, changes: Partial<Things[number]> = {}) => ({
    name,
    note: "",
    atVenue: false,
    isOpen: false,
    isHere: false,
    people: [],
    ...changes,
  })
  const tam = { name: "Lê Minh Tâm", answer: "yes" as const }
  const an = { name: "Minh An", answer: null }
  const things: Things = [
    thing("Keyboard", { note: "kèm chân và pedal", people: [tam] }),
    thing("Guitar acoustic", { people: [an, { ...tam, answer: "no" }] }),
    thing("Trống", { atVenue: true }),
    thing("Dây jack", { note: "4 sợi", people: [tam] }),
    thing("Cajon", { isOpen: true, people: [{ ...an, answer: "no" }] }),
    thing("Bass", { isOpen: true }),
  ]
  const list = (
    t: Texts,
    changes: Partial<GearMessageShow> = {},
    which = things,
    onDay = false
  ) =>
    plain(
      buildGearMessage(t, { ...about, ...changes }, which, { onDay })
    ).split("\n")

  it("lists each person's things, and asks for those that nobody brings", () => {
    expect(list(vi.core)).toEqual([
      "Đồ cần mang: Tình Ca Tình Ta",
      "Thứ Năm 14/1, mang đến Hội trường A trước 16:00",
      "Lê Minh Tâm: Keyboard (kèm chân và pedal), Dây jack (4 sợi)",
      "Minh An: Guitar acoustic",
      "Có sẵn tại chỗ: Trống",
      `Còn thiếu người mang Cajon và Bass. Mang được món nào thì báo ở đây nhé: ${LINK}`,
    ])
    expect(list(t)).toEqual([
      "Gear for Tình Ca Tình Ta",
      "Thu 14 Jan, at Hội trường A by 16:00",
      "Lê Minh Tâm: Keyboard (kèm chân và pedal), Dây jack (4 sợi)",
      "Minh An: Guitar acoustic",
      "Already at the venue: Trống",
      `Nobody is bringing Cajon or Bass yet. Please say here if you can: ${LINK}`,
    ])
  })

  it("asks for answers once everything has somebody, but not on the day, and for nothing when all is said", () => {
    const end = (texts: Texts, which: Things, onDay = false) =>
      list(texts, {}, which, onDay).at(-1)
    expect(end(vi.core, things.slice(0, 4))).toBe(
      `Mọi người xem đồ của mình và trả lời ở đây nhé: ${LINK}`
    )
    expect(end(t, things.slice(0, 4))).toBe(
      `Please check your things and answer here: ${LINK}`
    )
    expect(end(vi.core, things.slice(0, 1))).toBe(`Danh sách ở đây: ${LINK}`)
    expect(end(t, things.slice(0, 4), true)).toBe(`The list is here: ${LINK}`)
    // What nobody brings is missing on the day too.
    expect(end(t, things, true)).toBe(
      `Nobody is bringing Cajon or Bass yet. Please say here if you can: ${LINK}`
    )
  })

  it("names the other day, and only the show without a time or a place", () => {
    const before = { time: "18:30", day: { ...day, weekday: 3, day: 13 } }
    expect(list(vi.core, { by: before })[1]).toBe(
      "Diễn thứ Năm 14/1. Mang đến Hội trường A trước 18:30, thứ Tư 13/1."
    )
    expect(list(t, { by: before })[1]).toBe(
      "The show is on Thu 14 Jan. Bring everything to Hội trường A by 18:30 on Wed 13 Jan."
    )
    const none = { by: null, venue: "" }
    expect(list(vi.core, none)[1]).toBe("Thứ Năm 14/1, 19:30")
    expect(list(t, none)[1]).toBe("Thu 14 Jan, 19:30")
  })

  it("reminds one person of their things, and several by name", () => {
    const remind = (texts: Texts, ...names: string[]) =>
      plain(
        buildGearReminder(texts, {
          showName: about.showName,
          day,
          link: LINK,
          names,
          things: {
            venue: about.venue,
            by: about.by,
            names: ["Guitar", "Cajon"],
          },
        })
      )
    expect(remind(vi.core, "Lê Minh An")).toBe(
      `Thứ Năm 14/1 diễn Tình Ca Tình Ta, đồ mang đến Hội trường A trước 16:00. An mang Guitar và Cajon được không? Trả lời ở đây nhé: ${LINK}`
    )
    expect(remind(t, "Lê Minh An")).toBe(
      `Hi An. Tình Ca Tình Ta is on Thu 14 Jan, with everything at Hội trường A by 16:00. Can you bring Guitar and Cajon? Please answer here: ${LINK}`
    )
    expect(remind(vi.core, "Minh An", "Hà Thu")).toBe(
      `Thứ Năm 14/1 diễn Tình Ca Tình Ta. Còn Minh An và Hà Thu chưa trả lời về đồ cần mang. Mang được hay không thì báo ở đây nhé: ${LINK}`
    )
    expect(remind(t, "Minh An", "Hà Thu")).toBe(
      `Tình Ca Tình Ta is on Thu 14 Jan. Minh An and Hà Thu haven't said yet if they can bring their gear. Please answer here: ${LINK}`
    )
  })
})

describe("messages about sorting pictures", () => {
  const showName = "Tình Ca"
  const link = chatLinks.sorting("s")
  const request = (pictures: number, seen: number, forClub = true) =>
    buildSortRequest(vi.core, {
      showName,
      sort: { pictures, seen, forClub },
      link,
    }).split("\n")

  it("leads straight to the pictures, also for people outside the show", () => {
    expect(link).toMatch(/\/app\/shows\/s\/pictures\/sort$/)
    expect(request(3000, 0)).toEqual([
      "Cùng lọc ảnh: Tình Ca",
      "3.000\u00a0ảnh, mỗi người xem khoảng 40\u00a0ảnh, 2\u00a0phút",
      `Mọi người lọc giúp nhé: ${link}`,
    ])
    expect(request(3000, 0, false)[2]).toBe(
      `Người trong chương trình lọc giúp nhé: ${link}`
    )
  })

  it("says how many are left once somebody has begun", () => {
    expect(request(3000, 1760)[1]).toBe("Còn 1.240\u00a0ảnh chưa ai xem")
  })

  it("sends the editor to the best ones, or to all of them while there are none", () => {
    const editor = (best: number) =>
      buildEditorMessage(vi.core, {
        showName,
        chosen: 612,
        best,
        link: chatLinks.chosen("s", best > 0 ? "best" : undefined),
      })
    expect(editor(148)).toMatch(
      /148\u00a0ảnh đẹp nhất trong 612\u00a0ảnh đã chọn\n.*\?album=chosen&only=best$/
    )
    expect(editor(0)).toMatch(/\n612\u00a0ảnh đã chọn\n.*\?album=chosen$/)
  })

  it("thanks everybody without a name", () => {
    expect(
      buildSortDone(vi.core, {
        showName,
        chosen: 612,
        link: chatLinks.chosen("s"),
      })
    ).toBe(
      `Đã lọc xong ảnh: Tình Ca\n612\u00a0ảnh được chọn. Cảm ơn mọi người.\nXem ở đây nhé: ${chatLinks.chosen("s")}`
    )
  })

  it("asks for one picture to be removed, with the way to exactly that one", () => {
    expect(
      buildRemovalRequest(vi.core, {
        showName,
        link: chatLinks.picture("s", "chosen", "picture-1"),
      })
    ).toMatch(/^Nhờ bỏ một ảnh: Tình Ca\n.*\?album=chosen#picture-1$/)
  })
})

it("tells the chat about the pictures people took themselves", () => {
  const link = chatLinks.backstage("s")
  expect(link).toMatch(/^http.*\/app\/shows\/s\/pictures\?album=backstage$/)
  const text = buildBackstageMessage(vi.core, {
    showName: "Tình Ca",
    pictures: 23,
    link,
  })
  expect(text).toContain("23\u00a0ảnh")
  expect(text).toContain("Tình Ca")
  expect(text.endsWith(link)).toBe(true)
})
