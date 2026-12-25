/**
 * Why something was refused, in English. The keys are the contract (problems.ts). The sentences stand here because the
 * server needs them too, for `detail` (logs, tests, other clients). The Vietnamese ones are in
 * frontend/src/texts/vi/core/problems.ts, and TypeScript asks for every one of them.
 * In the frontend only texts/en may import this file, else everyone loads the English sentences.
 * Canonical copy: <repo>/contracts/problem-words.ts, synced by scripts/sync-contracts.sh.
 */

/** Fields whose name is part of a message, as they stand after "Enter". */
export const FIELD_NAMES = {
  "club-name": "a club name",
  "show-name": "a show name",
  "song-title": "a song title",
  "section-name": "a section name",
  "part-name": "a part name",
  "marker-name": "a name",
  thing: "a name",
  venue: "a venue",
  description: "a description",
  artist: "an artist",
  notes: "notes",
  note: "a note",
  location: "a place",
  "recording-key": "a recording key",
  key: "a key",
  "key-change": "a key change",
  "album-name": "an album name",
  "sort-hint": "a hint",
} as const
export type FieldName = keyof typeof FIELD_NAMES

/** "The show name" */
const nameOf = (field: FieldName) =>
  `The ${FIELD_NAMES[field].replace(/^an? /, "")}`
const songs = (n: number) => `${n} song${n === 1 ? "" : "s"}`
const minutes = (n: number) => `${n} minute${n === 1 ? "" : "s"}`
const dayAndMonth = (ymd: string) =>
  new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  })

type Max = { max: number }
type Named = { name: string }
type Thing = { thing: string }

export const PROBLEM_WORDS = {
  // Anything
  "not-found": "This isn't available any more, or you don't have access to it.",
  forbidden: "You don't have access to this.",
  unreadable: "Couldn't send this. Reload the page and try again.",
  "too-large": "This is too long to send. Shorten it and try again.",
  "not-from-here": "This request didn't come from Lossify.",
  "check-fields": "Check the highlighted fields.",
  "changed-meanwhile": "Someone has just changed this.",
  "already-exists": "This already exists.",
  "too-late-to-undo": "This can no longer be undone.",
  internal: "Something went wrong. Try again in a moment.",
  "database-down": "The database isn't reachable right now.",
  // On a server that sleeps when nobody uses it, or has just been replaced by a new one
  "server-waking":
    "Lossify is starting after a quiet spell. This usually takes about a minute.",
  "database-away": ({ maybeSaved }: { maybeSaved: boolean }): string =>
    maybeSaved
      ? "The connection broke while this was being saved. Check whether it's there before you try again."
      : "Lossify can't reach its data right now. Try again in a moment.",
  "database-full":
    "Nothing can be saved at the moment, because the free plan of the database is used up. Everything can still be read. Tell the person who runs the Lossify server.",
  "too-many-requests": "Too many requests. Wait a minute and try again.",
  "too-many-tries": ({ wait }: { wait: number }) =>
    `Too many attempts. Try again in ${wait === 1 ? "a minute" : minutes(wait)}.`,
  "too-many-tabs": "Lossify is open in too many tabs. Close some of them.",
  "too-many-people":
    "Too many people are using Lossify right now. Try again in a minute.",
  "changed-a-lot":
    "You've made too many changes in the last 24 hours. Try again tomorrow.",

  // Signing in
  "sign-in": "Sign in to continue.",
  "sign-in/dev-off": "Developer sign-in is off here.",
  "sign-in/wrong-code": "This code isn't right.",
  "sign-in/google": "Couldn't sign you in with Google. Try again.",
  "sign-in/other-account":
    "This email is linked to a different Google account. Ask a club admin.",

  // A club and who may do what in it
  "club/closed":
    "You can't start a club here. Ask the person who runs this server.",
  "club/already-in":
    "You're already in a club. Leave it before you start another one.",
  "club/not-empty":
    "There are other people in this club. Only the last person can delete it.",
  "club/no-room":
    "This server has no room for another club. Ask the person who runs it.",
  "club/no-more-today":
    "No more clubs can be started here today. Try again tomorrow.",
  "club/full": "This club is full. Ask a club admin for help.",
  "club/max-people": ({ max }: Max) =>
    `A club can have up to ${max} people. Remove someone first.`,
  "club/max-invited": ({ max }: Max) =>
    `You already have ${max} open invitations. Share the invite link instead, or ask a club admin.`,
  "club/max-shows": ({ max }: Max) =>
    `A club can have up to ${max} shows. Delete an old one first.`,
  "club/only-admins": "Only club admins can do this.",
  "club/only-admins-invite":
    "You can't invite people to this club. Ask a club admin to do it.",
  "club/only-admins-see": "Only club admins and show admins can see this.",
  "club/only-admins-see-members":
    "Only club admins and the admins of upcoming shows can see the member list.",
  "club/own-role": "You can't change your own role.",
  "club/last-admin":
    "You're the only club admin. Make someone else a club admin first.",
  "invite/expired":
    "This invite link has expired. Ask a club admin for a new one.",
  "invite/invalid":
    "This invite link doesn't work any more. Ask a club admin for a new one.",
  "invite/closed": "This invitation isn't open any more.",
  "request/club-busy": ({ max }: Max) =>
    `This club already has ${max} open requests. Try again in a few days.`,
  "request/max-open": ({ max }: Max) =>
    `You can have up to ${max} open requests. Withdraw one first.`,

  // A show and its people
  "show/only-admins": "Only show admins can do this.",
  /** To an admin of a show for which isOverForAdmins (logic.ts) is true. */
  "show/over": "This show is over. Only a club admin can do this.",
  "show/same-name": ({ name }: Named) =>
    `There's already a show called “${name}”. Choose another name.`,
  "show/own-parts": ({ name }: Named) =>
    `${name} chose their own parts. Only they or a club admin can change them.`,
  "person/not-here": "This person isn't in this show.",

  // Songs and the setlist
  "song/not-here": "This song isn't in this show.",
  "song/exists": (song: {
    title: string
    inLineup: boolean
    proposedBy: string | null
  }) =>
    `“${song.title}” is already in ${song.inLineup ? "the setlist" : "Ideas"}${song.proposedBy ? `, suggested by ${song.proposedBy}` : ""}.`,
  "song/in-lineup": "This song is already in the setlist.",
  "song/not-in-lineup": "This song isn't in the setlist any more.",
  "song/only-admins-add":
    "Only show admins can add a song straight to the setlist.",
  "song/only-admins-cast": "Only show admins can choose who plays.",
  "song/only-admins-lineup":
    "Only show admins can change or delete a song in the setlist.",
  "song/only-proposer":
    "Only show admins and the person who suggested this song can change or delete it.",
  "song/not-on-it": "You don't have a part in this song.",
  "song/max": ({ max }: Max) =>
    `A show can have up to ${max} songs. Delete some ideas first.`,
  "section/gone": "This section doesn't exist any more.",
  "section/same-name": ({ name }: Named) =>
    `There's already a section called “${name}”. Choose another name.`,
  "section/not-empty": ({ name, count }: Named & { count: number }) =>
    `“${name}” still has ${songs(count)}. Move or remove ${count === 1 ? "it" : "them"} first.`,
  "section/max": ({ max }: Max) =>
    `A show can have up to ${max} sections. Delete an empty one first.`,
  "link/site-silent":
    "Couldn't reach the site this link goes to. Try again, or type the title yourself.",

  // Backstage pictures
  "backstage/not-a-picture":
    "This isn't a picture Lossify can use. Try another one.",
  "backstage/only-admins":
    "In this club, only show admins add backstage pictures.",
  "backstage/over": "Pictures can be added until two weeks after the show.",
  "backstage/max-day": ({ max }: Max) =>
    `You can add up to ${max} pictures a day. You can add more tomorrow.`,
  "backstage/max": ({ max }: Max) =>
    `A show can have up to ${max} backstage pictures. Delete some first.`,
  "backstage/max-kept": ({ max }: Max) =>
    `You can keep up to ${max} pictures of a show. Turn off “Kept” for another one first.`,
  "backstage/max-deleted": ({ max }: Max) =>
    `You can delete up to ${max} pictures of others a day. Ask a show admin for more.`,
  "backstage/ended":
    "The other pictures are gone by now. If you don't need this one any more, delete it.",
  "backstage/no-room":
    "There's no room for more pictures right now. Ask the person who runs this server.",
  // A free host sends only so much in a month, and then stops the whole app. The pictures stop before that.
  "pictures/large-paused": ({ from }: { from: string }) =>
    `Lossify has sent almost as many pictures as it can this month. The large ones are back on ${dayAndMonth(from)}.`,
  "pictures/paused": ({ from }: { from: string }) =>
    `Lossify has sent as many pictures as it can this month. They're back on ${dayAndMonth(from)}.`,

  // Pictures of a show
  "picture/known": "These pictures are already here.",
  "picture/gone": "This picture is already gone.",
  "picture/max": ({ max }: Max) =>
    `An album can have up to ${max} pictures. Put the rest in another album.`,
  "album/max": ({ max }: Max) =>
    `A show can have up to ${max} albums. Remove an old one first.`,
  "album/gone": "This album is gone.",
  "album/sorted": "People have already sorted pictures of this album. To take it off, choose “Remove this album”.",
  "picture/many-hidden": ({ max }: Max) =>
    `You can remove up to ${max} single pictures from a show. Beyond that, remove them from the Drive folder.`,
  "sort/exists": "The pictures of this show are already being sorted.",
  "sort/gone": "Nobody is sorting pictures here any more.",
  "sort/needs-key":
    "Lossify can't look into Google Drive folders yet. Ask whoever runs the server.",

  // Rehearsals and free time
  "rehearsal/exists": "This rehearsal is already planned.",
  "rehearsal/over": "This rehearsal is over.",
  "rehearsal/not-here": "This rehearsal doesn't exist any more.",
  "rehearsal/moved":
    "The time or place of this rehearsal has changed. Check it and answer again.",
  "rehearsal/you-not-called": "You're not needed at this rehearsal.",
  "rehearsal/not-called": "This person isn't needed at this rehearsal.",
  "rehearsal/max": ({ max }: Max) =>
    `A show can have up to ${max} rehearsals. Delete some old ones first.`,
  "poll/set-already": "The time has just been set. Answer for the rehearsal.",
  "poll/over": "This rehearsal isn't choosing a time any more.",
  "poll/time-gone":
    "This time has just changed or been taken off. Look at the list again.",
  "poll/last-time": "This is the only time left. Add another one first.",
  "poll/max-times": ({ max }: Max) =>
    `A rehearsal can have up to ${max} times to choose from.`,
  "poll/full": "This rehearsal has enough suggested times already.",
  "poll/not-your-time":
    "Only show admins and the person who suggested this time can take it off.",
  "poll/others-answered":
    "Others have answered this time. If you can't come, change your answer.",
  "poll/someone-missing":
    "You can set this time once everyone has answered and nobody is missing.",
  "poll/ask-admin": "Only show admins can set this time.",
  "poll/own-word": ({ name }: Named) =>
    `${name} has already answered this time.`,
  "poll/answer-first": "Say first that you'll be late or can't come.",
  "poll/decided":
    "The time has been decided. Talk to a show admin if it doesn't suit you.",
  "poll/present-time": "The rehearsal is at this time already.",
  "poll/after-show": "This is after the show.",
  "poll/past-midnight": "A rehearsal has to end on the same day, by 24:00.",
  "poll/max": ({ max }: Max) =>
    `A show can have up to ${max} rehearsals without a time. Set or cancel one first.`,
  "free-time/max": ({ max }: Max) =>
    `One person can have up to ${max} free times. Remove some, or mark fewer and longer ones.`,
  "free-time/only-admins":
    "Only club admins, and admins of an upcoming show this person is in, can mark free time for them.",

  // What to bring to a show
  "gear/on-list": ({ thing }: Thing) => `${thing} is already on the list.`,
  "gear/gone": ({ thing }: Thing) => `${thing} isn't on the list any more.`,
  "gear/taken": ({ name, thing }: Named & Thing) =>
    `${name} is already bringing ${thing}.`,
  "gear/there": ({ thing }: Thing) =>
    `${thing} is already there, so nobody needs to bring it.`,
  "gear/not-asked": ({ thing }: Thing) =>
    `You aren't down to bring ${thing} any more.`,
  "gear/not-theirs": ({ thing }: Thing) =>
    `This person isn't bringing ${thing} any more.`,
  "gear/moved":
    "The date or venue of this show has changed. Check it and try again.",
  "gear/not-in-show": "Only people in this show can bring something.",
  "gear/over": "This show is over.",
  "gear/not-yet": ({ thing }: Thing) =>
    `It's too early to say that ${thing} is here.`,
  "gear/max": ({ max }: Max) =>
    `A list can hold ${max} things. Remove one first.`,

  // Lossify AI
  "ai/busy": "Lossify AI is still answering your last message.",
  "ai/not-on-server":
    "Lossify AI isn't set up on this server. Everything else still works.",
  "ai/not-for-club":
    "Lossify AI isn't set up for this club. Everything else still works.",
  "ai/not-for-club-yet":
    "This club can't use Lossify AI yet. The person who runs the server has to turn it on first.",
  "ai/off":
    "Lossify AI is off for this club. A club admin can turn it on in the club's settings.",
  "ai/consent":
    "Read what Lossify AI does with your data and agree before you use it.",
  "ai/max-today": ({ max }: Max) =>
    `You've used your ${max} messages for today. You can write again after midnight.`,
  "ai/budget":
    "Lossify AI has reached its limit for this month. Everything else still works.",
  /** `from`: a day on the club's calendar, "2027-01-01". */
  "ai/share": ({ from }: { from: string }) =>
    `You've reached your own limit for Lossify AI this month. You can use it again from ${dayAndMonth(from)}.`,
  "ai/answer-gone": "This answer isn't available any more.",
  "ai/suggestion-gone": "This suggestion isn't available any more.",
  "ai/applying": "This suggestion is being applied.",
  "ai/applied": "You've already applied this suggestion.",
  "ai/closed": "This suggestion can't be applied any more.",
  "ai/expired": ({ wait }: { wait: number }) =>
    `Suggestions expire after ${minutes(wait)}. Ask again for a new one.`,
  "ai/song-exists": "This song is already in the show.",
  "ai/show-changed":
    "The show has changed since this suggestion, so nothing was applied. Ask again for a new one.",

  // Under a field
  "field/wrong": "Check this.",
  "field/missing": ({ field }: { field: FieldName }) =>
    `Enter ${FIELD_NAMES[field]}`,
  "field/too-long": ({ field, max }: { field: FieldName } & Max) =>
    `${nameOf(field)} can be up to ${max} characters`,
  "link/too-long": ({ max }: Max) => `A link can be up to ${max} characters`,
  "link/no-http": "Enter a link that starts with http:// or https://",
  "link/hidden": "This link hides where it goes. Copy the address again.",
  "link/other-site":
    "Lossify can only read links to one song on YouTube, SoundCloud or Spotify. You can still type the title yourself.",
  "link/not-public":
    "Couldn't read this link. The recording may be private or deleted. You can still type the title yourself.",
  "link/not-drive":
    "This isn't a link to a picture or folder in Google Drive.",
  "link/google-photos":
    "Google Photos albums can't be shown here. Put the pictures in a Google Drive folder and paste its link.",
  "picture/none": "Paste a Google Drive link",
  "email/missing": "Enter an email address",
  "email/wrong": "Check this email address",
  "email/none": "Enter at least one email address",
  "email/max": ({ max }: Max) => `Add up to ${max} email addresses at a time`,
  "dev-code/missing": "Enter the developer code",
  "part/none": "Keep at least one part",
  "part/twice": "Two parts have the same name",
  "part/listed-twice": "This part is listed twice",
  "part/max": ({ max }: Max) => `A song can have up to ${max} parts`,
  "marker/max": ({ max }: Max) => `You can mark up to ${max} parts of a song`,
  "time-zone/unknown": "Choose a time zone from the list",
  "person/none": "Choose at least one person",
  "person/twice": "Someone is listed twice",
  "person/max": ({ max }: Max) => `A part can have up to ${max} people`,
  "person/not-in-club": "This person isn't in the club",
  "person/not-in-show": "This person isn't in the show",
  "show/name-taken": "There's already a show with this name",
  "song/none": "Choose at least one song, or choose “Everyone”",
  "song/twice": "A song is listed twice",
  "song/not-in-this-lineup": "This song isn't in the setlist",
  "number/whole": "Enter a whole number",
  "tempo/range": ({ min, max }: { min: number } & Max) =>
    `Enter a tempo from ${min} to ${max}`,
  "search/short": ({ min }: { min: number }) =>
    `Type at least ${min} characters`,
  "time/end-first": "The end must be after the start",
  "time/past": "Choose a time from today onwards",
  "rehearsal/max-songs": ({ max }: Max) =>
    `Choose up to ${max} songs, or choose “Everyone”`,
  "rehearsal/no-place": "Enter a place",
  "rehearsal/no-day": "Choose a date",
  "rehearsal/no-start": "Choose a start time",
  "rehearsal/no-end": "Choose an end time",
  "poll/none": "Choose at least one time",
  "poll/twice": "A time is listed twice",
  "rehearsal/too-long": ({ max }: Max) =>
    `A rehearsal can be up to ${max} hours`,
  "free-time/too-long": ({ max }: Max) =>
    `One free time can be up to ${max} hours`,
  "answer/not-yours": "Only they can remove their own answer",
  "answer/only-time": "Enter only the time, for example 19:30",
  "gear/after-start": "Choose a time before the show starts",
  "gear/max-people": ({ max }: Max) =>
    `Up to ${max} people can bring one thing`,
  "ai/adults": "Lossify AI is for people aged 18 or older",
  "ai/new-text": "This text has changed. Read it again before you agree.",
  "message/missing": "Write a message",
  "message/too-long": ({ max }: Max) =>
    `Messages can be up to ${max} characters`,
}

/** The same sentences in another language: one for each reason, with the same values. */
export type ProblemWords = typeof PROBLEM_WORDS
