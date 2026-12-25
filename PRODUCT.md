# Lossify

Status: written 2026-12-23 from the repository and the owner's brief. The owner asked for no interview, so facts marked *(inferred)* come from the code, the seed data and research, not from a confirmed answer.

## What it is

Lossify is where a music club gets a show ready. One place holds the show's running order, who sings or plays what, in which key and how fast, how each song goes, when everybody rehearses, and what is still missing.

What makes it different from a chat group plus a spreadsheet: every song carries its own recording, key, tempo, parts, practice loops and readiness, so the same record serves the singer practising alone at night, the show admin booking a room, and the band on stage.

## Who uses it

| Person | Situation | Job |
| --- | --- | --- |
| Singer or player (most people) | On a phone, between classes, in a corridor before rehearsal, at home at night | Know what I perform, in which key, hear it, practise the hard part, know when and where to be |
| Show admin | Laptop in the evening, phone during rehearsal | Cast songs, find a time most people can make, see who is not ready |
| President (club admin) | Laptop | Start shows, invite people, keep everything moving |
| Newcomer | First opens a link on a phone, from a chat or a public post | Join or ask to, say what I can play, understand what happens next |

Club size: 50–200 people. Shows: a few per term *(inferred)*.

## Platform

web (phone-first; dense planning views on desktop)

## Language

Vietnamese and English. Vietnamese is what everybody sees first; the switch “Tiếng Việt | English” is on the pages before sign-in, on Me and in the account menu, and the choice goes with the account. Both languages are written, not translated: short, exact, friendly, never like an advertisement or an office (`frontend/WORDING.md`). Names that a club has stored are never translated.

Song titles, people and venues are Vietnamese, with full diacritics everywhere. A person's given name comes last ("Minh An" is greeted as "An"). Dates and times are shown in the club's timezone, 24-hour clock.

## Facts that must stay true

- Two roles at two scopes: admin and member, for the club and for each show. The server decides access; the interface only hides controls.
- Somebody who is in no club can start one in the app, unless the person who runs the server closed that. They become its first admin. The last person in a club can delete it, so nobody is stuck in one, and one that nobody uses goes by itself.
- A club's time zone is chosen when it starts and stays.
- A song moves from **Ideas** to the **Setlist**. One record, never copied. Whoever suggested it may edit it while it is an idea, except who plays. A deleted song can be brought back for 15 minutes, with its parts and what people said about it. It comes back as an idea.
- Warnings never block a show admin. They inform.
- People speak for themselves. Nobody sets another person's readiness. A show admin may write down an answer that somebody gave by voice, about a rehearsal, a time that is being chosen or what they bring, choose parts for somebody who has not chosen any, and fill in free time for the people in their show. A club admin may do that for everybody in the club, and may also correct parts that somebody chose, or take them away. Each of these says who wrote it, and the person can always replace it. Parts and free time that are right they confirm with one tap, and then it is their own word. Until then the app keeps the free time that they had marked themselves, and one tap brings it back. Nobody writes a reason for somebody else. Show admins and club admins can read it, the person can delete it at any time, and it goes by itself 30 days after the rehearsal.
- The people a rehearsal needs can settle its time together. A show admin offers several times, also for a rehearsal that is set already, and everybody needed says for each one whether they come, come late or can't, and can suggest more. A show admin sets one of them. Somebody who is needed can do that too, once everybody has answered, nobody is missing, the place is known and the time came from an admin. The app never sets one by itself. Until then a rehearsal without a time is in no calendar and keeps nobody busy, and one that is set keeps the time it has.
- Somebody who comes late or can't come to a rehearsal that is set can suggest one other time. Only show admins see it, and they set it, keep the old one or ask everybody again.
- When a rehearsal moves, everyone else answers again, except to a time they were asked about: what they said about it counts. Whoever moves it keeps their own "Coming". When a show gets another day, everyone else answers again about what they bring.
- What a show needs on stage follows from its setlist: one line for each instrument, and what admins add. Admins choose who brings it or say that it is at the venue. Nobody is taken to bring what they play, and choosing by who plays asks everyone, also the admin who chose. Only admins see who said no.
- Only club admins turn the invite link on or off, renew it and remove people. They can let show admins pass the link on and add people by email.
- A club has two links. The invite link is for its own chat: whoever opens it is in. The other one is for public posts: whoever opens it can only ask to join, and a club admin says yes or no. Only club admins see that link and who asks. Lossify reads no comments and no posts, and tells nobody by message that they are in: they open the link again to see it.
- A day after a show began, its admins can still correct it, but no longer invite, see or fill in free time or, if they run no other show ahead, see the club's members. Only a club admin can then give it a new date.
- Adding somebody by email is a question. They are in the club once they sign in and choose "Join"; show admins can plan with them before that. "Decline" takes them out again, and nobody gets a message. Whoever is in a club already is asked on Home and on Me, and can be in several.
- People type a tempo or tap it. Nothing guesses it, the assistant included, and a song without one is not a to-do.
- In stage view the metronome is only a picture. A phone never clicks in front of an audience.
- Club admins can look up what changed in the past year and who did it: people, shows, settings. Never who practised, who answered late or why somebody can't come.
- Charts answer a question about the club or a show and say what to do. They help to plan and never grade people.
- Show admins can add links to pictures in the club's Google Drive: posters, costumes, the evening itself. Everybody in the show sees them in one place, the tab **Pictures**. Of these albums Lossify keeps the links, never the pictures, so whoever has the link in Drive can see them outside the app too. The page says so where links are added.
- After a show everybody can sort its pictures together, 40 at a time. The app shares out the work, people decide. Whoever edits them gets the best ones first, and the originals.
- Whoever is in a show takes pictures for it in the app ("Hậu trường", *Backstage*). They are filed by show and day, and end 30 days after the show. No likes, no counts, no notifications, and nobody can see who looked. Everybody in the show can delete any of them. A show admin can keep one for two years, such as the stage as it was built up, and the admins of the next show at the same place see it.
- Nobody sees another club's data.
- No paid service is needed to run the app. Integrations that need a key are optional and disappear cleanly when the key is missing.
- Runs as one process on one SQLite file.

## Integrations and content rights

- Recordings are played through the provider's own embedded player, loaded only after a tap. Lossify does not download, extract, change or re-host that audio. A singer can open an audio file of their own to change its key and speed; that file never leaves their device.
- Lyrics are not fetched or stored automatically: rights are unclear. A song can link to the club's own sheet.
- No third-party artwork is shown: the providers' terms restrict it. Every show and song has a drawn cover of our own (an ink and a motif) that people can choose. The pictures of a show are the club's own; whoever adds them is asked to add only what the people in them agree to share.

## Assistant

An optional assistant helps with planning and practice. It says it is an AI, works only with what the signed-in person can already see, asks before it changes anything, records what it did, and can be switched off by the club.

## Accessibility

WCAG 2.2 AA. Usable one-handed on a phone, with a keyboard on desktop, with reduced motion, and in both light and dark.

## Open decisions

- Deployment target and real domain.
- Whether past shows need an archive with recordings.
- The Vietnamese wording: no Vietnamese reader has checked it yet. The open cases are in `frontend/WORDING.md`, at the end of part A.
