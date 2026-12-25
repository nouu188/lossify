/**
 * How Lossify AI works: what it is for, what it is given, who gets it and how to say no. Every line must stay true of
 * the code (backend/src/modules/ai/README.md), and say the same in both languages.
 */
export const about = {
  title: "How Lossify AI works",
  intro:
    "Lossify AI is a computer program, not a person. It helps you plan shows and never decides anything.",

  does: {
    title: "What it does",
    list: [
      "Answers questions about your shows: songs, keys, parts, rehearsals, and what to practise next.",
      "Finds times when people are free, for show admins.",
      "Prepares changes: a new song idea, a new place in the setlist, a part, a key or a rehearsal. You see before and after, and nothing is saved until you apply it.",
    ],
  },
  doesNot: {
    title: "What it doesn't do",
    list: [
      "Change, delete or send anything on its own.",
      "Rank, score or judge people, their voices or how reliable they are.",
      "Listen to recordings, imitate voices or write out lyrics.",
      "Give health, legal or money advice.",
    ],
  },
  how: {
    title: "How it answers",
    text: "It reads your message, looks up what it needs in the shows you can see, and writes an answer from that. Each answer says what it looked at. It can still be wrong, so check names, keys and times.",
  },
  sent: {
    title: "What it sends, and where",
    /** `model`: its name, as the company calls it. Unknown where the club has no AI. */
    to: ({ model }: { model: string | null | undefined }) =>
      `Your message and the parts of your shows it needs go to Anthropic, a company in the United States${model ? `, for its model ${model}` : ""}. Depending on what you ask, that is:`,
    list: [
      "Shows and songs: names, dates, places, titles, artists, keys, tempos, lengths, the running order and how many people like an idea.",
      "Rehearsals: when and where they are, who is needed and what each person answered.",
      "People: their parts, what they sing or play and the keys that suit them.",
      "How ready people are: a count for each song, and your own answers when you ask about yourself.",
      "Free time, when a show admin asks: times when people can meet, who is missing then, and who hasn't marked any. A question about one person sends the times when that person is free.",
    ],
    names:
      "Members appear as codes such as P1 instead of names, and those who asked to be left out as “a member who opted out”. The name swap works for names Lossify recognises, not for nicknames or for people outside the club. Emails, photos, sign-in details, links and notes from Lossify are never sent.",
    kept: "Anthropic normally deletes this within 30 days, or keeps it longer when a message is flagged for misuse. It doesn't train its models on it.",
  },
  kept: {
    title: "What Lossify keeps",
    list: [
      "Your chats: 30 days, or until you delete them.",
      "A log without any text (when, which model, which tools, applied or not): 180 days. For the first 35 days it also holds your account, to count the daily and monthly limits, even if you delete your history.",
      "Answers you report: your club admins see the reason, and the text only if you allow it.",
    ],
  },
  choices: {
    title: "Your choices",
    text: ({ club }: { club: string | undefined }) =>
      `It's off until you turn it on. You can turn it off again, download or delete your chats, or be left out when others use it. Everything else in Lossify works without it. For questions about your data, ask the club admins of ${club ?? "your club"}.`,
    settings: "Open my AI settings",
  },
}
