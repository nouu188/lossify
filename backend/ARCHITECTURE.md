# Backend architecture

Controller → service → pure logic (`src/contracts/logic.ts`) → Prisma. No repositories, no ports.

## Modules

| Module | Folder | Role |
|---|---|---|
| system | `modules/system` | `GET /api/health`: can the database be written? |
| identity | `modules/identity` | Google and developer sign-in, sessions, sign out here or everywhere, the language somebody chose (`PATCH /api/me`), daily clean-up of old sessions, clubs and accounts nobody uses, requests to join, old club history, the notes on answers 30 days after the rehearsal, and times to choose from a week after the last of them, `GET /api/me` |
| realtime | `modules/realtime` | One SSE stream per tab (`GET /api/events?workspaceId=`), in-memory hub. At most 10 streams per person; a stream ends with its session |
| workspaces | `modules/workspaces` | Starting and deleting a club, its settings, invite link and members, a person's answer to an invitation by email, the link for public posts and the requests to join that come with it, and its history for club admins |
| spaces | `modules/spaces` | Shows and show people |
| lineup | `modules/lineup` | Songs, sections, the setlist (`Space.lineup`), parts, likes, readiness, own keys, markers in a recording |
| scheduling | `modules/scheduling` | Rehearsals and replies, choosing the time of one together (see below), free time, Home, private calendar feed (`GET /api/calendar/:token.ics`) |
| music | `modules/music` | Song search (club songs and the iTunes catalogue) and title lookup for YouTube, SoundCloud and Spotify links |
| pictures | `modules/pictures` | Pictures of a show in Google Drive: albums made from pasted links, with an undo that takes back one change and nothing else (`take-back.ts`). With a key it lists a shared folder through Google's official interface, with the outside client of `music`. People also sort the pictures of a show together there (`picture-sort.service.ts`, see "Sorting pictures") |
| gear | `modules/gear` | What has to be brought to a show and who brings it. The list is made from the setlist at every read (`common/gear-list.ts`), which Home, the overview and the calendar feed use too; writing is in `common/gear-store.ts` |
| insights | `modules/insights` | Overview and charts for admins. Counts only the shows and people that `AccessService.insights` lets the caller see. Reads only |
| backstage | `modules/backstage` | Pictures that people take in the app, for the show they are in ("Hậu trường"). The only module that keeps files. See "Backstage pictures" |
| ai | `modules/ai` | Lossify AI: streaming chat, lookups, suggestions a person applies. See its own `README.md` |

`music`, `pictures` and `ai` are the only modules that call other servers. `music` calls four fixed public addresses without a key, with a 3 s timeout, and never sends anything about a person. `pictures` calls one fixed address of Google (`drive-api.ts`) and only with `GOOGLE_DRIVE_API_KEY`; it asks about the folder of an album that is in the database, never about an id from a request, and for sorting also about the folders that Google named inside it. For the tab it waits 5 s for a whole folder and keeps no answer: people who ask at the same moment share one. After silence, an answer that broke off, 429 or 5xx it leaves Google alone for a minute, tab and sorting together. Whatever goes wrong there is no error for the page but `{ show: "google" }`, Google's own view. `ai` does nothing without `ANTHROPIC_API_KEY`. The app works without any of them.

Shared code lives in `src/common` (global `CommonModule`): `AccessService` (every authorization check), `AppError` and the RFC 9457 filter, `ZodPipe`, `texts.ts` (the few texts the server writes itself), Json column parsers, mappers from rows to DTOs, data-cleanup helpers for removals, `UndoMemory` (what a removal from a show, a replaced rehearsal answer, a deleted song, a part that went from several songs, setting a time that was chosen together, putting free time back, a change of pictures or of the things to bring took away, for 15 minutes and only in memory), `endAiChats`, `assertRoom` (how much a club can hold), `logSecurity`, `recordEvent` (one line in the club's history), and `lockSpace` / `lockMember` / `lockUser` / `lockClub` (no-ops on SQLite).

## Request flow

1. Express middleware (`app.setup.ts`): trace id, security headers, `no-store` for API answers, with `ORIGIN_SECRET` the way in (`common/way-in.ts`), four reads of everybody at a time while saves pass them (`common/reads-in-turn.ts`), the built page when `WEB_DIR` is set (`page.ts`, which sends the packed copy `name.js.br` of a file where there is one, and writes the name of the club into the page of a link that works, for the preview in a chat: `common/page-card.ts`), cookies, CORS allow-list, origin check for POST/PUT/PATCH/DELETE, JSON body of at most 100 kB.
2. Global guards: `SessionGuard` resolves the cookie into `req.viewer` and enforces sign-in unless the route is `@Public()`. `UserThrottlerGuard` limits requests per person, or per address without a session (`common/rate-limits.ts`): per route, for everything together, and for writes. `FairShareInterceptor` then lets four requests of one person run at a time.
3. Pipes: `Body$(schema)` / `Query$(schema)` validate with the contract zod schemas (422 with field paths). `IdParam` answers 404 for malformed ids.
4. The service asks `AccessService` for permission, then does every read-modify-write in one `prisma.$transaction(async (tx) => …)`. Never await a timer, a network call or a file inside it: all queries share one connection.
5. After the transaction commits, the service calls `realtime.publish(...)` for each kind of thing that changed. Never before commit. A change of free time names the shows of that person (`showIds`), so that only their admins hear of it.
6. Errors leave through `ProblemDetailsFilter` as `application/problem+json`.

## Sorting pictures

After a show people look through its pictures together: the server hands out portions of about 40 neighbouring pictures, each to one person at a time, and keeps one letter for each picture. `PictureSortService` has the routes. What decides something is pure and has its own tests: `sort-order.ts` (order, copies, RAW beside JPG, where a portion ends) and `sort-portions.ts` (who gets which one, what an answer changes, what a new look adds).

- **No request waits for Google.** `SortLooks` looks into the folders in the background, one look for each show, and writes down what it has at least every 30 s, so that people can begin. `FolderWalk` can stop anywhere and goes on where it was. A look starts only when somebody comes: 10 minutes after a good one, a minute after trouble or while an album is closed, 10 s after "Try again". Changing the albums or hiding a picture starts one at once. So a page that waits for Google has to ask again by itself. What the server knows about a look is in memory; after a restart the next visit looks again. One exception: the names of a list (`GET …/sort/names`) are read while the person waits, for 20 s at most.
- **A look that somebody overtook writes nothing.** When the folders change, or the sorting or the show goes, in the middle of a look, it notices, before and inside its transaction, that it is about something else by now.
- **Events are braked** (`SortNews`). What an admin does and the end of a look are told at once. Progress of the people who sort: the first at once, then once in 10 s for each show; while folders are read, once in 5 s. Saving publishes nothing else, so 40 people make no storm.
- **Forgetting** (`SortCleanupService`): every 10 minutes the server forgets who had which portion once 30 minutes have passed since their last answer, and at the start also portions of albums that no undo can bring back.
- `AccessService.pictureHelper` lets the whole club in while the admin wants that. It is only for `next` and `portions/:portionId`; everything else goes through `space` and `spaceManager`.
- **The letters follow what is there.** Whatever changes the albums, their pictures, `HiddenPicture` (`hidden-pictures.ts`) or the albums of the sorting calls `settleLetters` in the same transaction. Nothing else decides what counts. Every answer with pictures leaves hidden ones out, and limits count only what people can see.
- `Undo` of adding pictures refuses (`409 album/sorted`) to take away an album that people have sorted. "Remove this album" asks first, and can be undone itself.

## Texts

People read Vietnamese or English, and the page knows which. So the server sends no sentences to show, only what happened:

```ts
throw new AppError(409, 'limit/reached', because('club/max-shows', { max: LIMITS.showsPerClub }));
// { …, "reason": "club/max-shows", "values": { "max": 100 }, "detail": "A club can hold 100 shows. Delete an old one first." }
```

- `contracts/problem-words.ts` has every reason with its values and its English sentence. `detail` is made from it, for logs, tests and other clients. The page has the sentences for people (`frontend/src/texts/*/core/problems.ts`).
- **A new refusal:** add the reason with its English sentence to `contracts/problem-words.ts`, run `scripts/sync-contracts.sh`, throw it with `because(…)`. `tsc` in `frontend/` then asks for the Vietnamese. Values are names, numbers and days, never a finished text.
- A schema says `why('field/missing', { field: 'venue' })` as its message; `ZodPipe` and `fieldError` turn that into `reason`, `values` and `message`. `englishOf(message)` opens it for a script or for the model behind Lossify AI.
- Every refusal has a reason: `AppError` and `fieldError` do not take a finished sentence, and the e2e helper `http()` fails when the API refuses without one. `frontend/src/lib/problem.test.ts` goes through all reasons in both languages.
- What the server has to write itself is in `common/texts.ts`, in both languages: the calendar feed, the first parts of a club, the first section of a show and the suggestions of Lossify AI. `textsFor(user.language)`; null means Vietnamese. When a club or show is made, the page also says which language is on the screen. Names that are stored stay as they are, with one exception that a club admin asks for: `POST /api/workspaces/:id/parts/names` gives the first parts of a club (`DEFAULT_PARTS`) the names of the other language in its list, in what people can play, in every song and in what is to be brought to a show, in one transaction (`part-names.service.ts`). It also knows the names that the first parts had before (`FORMER_PART_NAMES`: “Vocal” is now “Vocals” in a new club). The answer names the way back for each of them (`undoable`), so that Undo gives exactly the old names. Each changed song gets a new version. Renaming one part in the settings only changes the list. Who can take a part (`canPlayPart` in `contracts/logic.ts`) does not depend on the language either: “Hát chính” fits “Hát bè” as “Vocals” fits “Backing vocals”. One stored name is not a name: `FORMER_MEMBER` in `contracts/constants.ts`, which the page says in the language of the reader.

## Choosing a time together

A `RehearsalPoll` is a rehearsal without a time, or other times for one that is set. Its id is the id of the rehearsal, before and after, so a link that was sent at the beginning goes on working.

| File in `modules/scheduling` | What it decides |
|---|---|
| `rehearsal-polls.service.ts` | The twelve routes: `spaces/:spaceId/rehearsal-polls…`, and `rehearsals/:rehearsalId/poll`, `/times` and `/unset` |
| `poll-rules.ts` | What is refused, and with which reason |
| `poll-mapper.ts` | Who reads what and who may set or take off a time (`canSet`, `canRemove`), for the page and for the server. Nothing else turns these rows into an answer of the API |
| `poll-loader.ts` | The only way to read polls: with times, answers and names in five queries, however many there are. The tab, Home and the overview use it |
| `poll-writes.ts` | The rows of times and answers, and the undo of a set time |
| `rehearsal-writes.ts` | How a rehearsal is made and moved, by hand and out of a time that was chosen |

- Nothing that lists rehearsals knows one without a time: calendar, busy hours, warnings and charts read `Rehearsal` only.
- Whoever comes second learns what happened: 409 `poll/closed` with the rehearsal when a time was set, 409 `poll/time-gone` with the poll when a time was taken off. A change by an admin leaves every time alone that the request does not name.
- When a rehearsal gets longer, its times get new ids. An answer from a page that still shows the old length is then refused instead of counting for the new one.
- Undoing a set time loses no newer word: a reply to the rehearsal since then becomes the answer to that time. Where the time had only been suggested, the suggestions come back as they were, without that of somebody who has said since that they can't come. If none is left, no `RehearsalPoll` comes back, and `unset` answers with `poll: null`.
- A set time is checked like one set by hand: `assertNotDuplicate` also when the old time comes back. That refusal keeps the undo, because somebody can move what is in the way.
- Events: `rehearsal-polls` for one without a time, `rehearsals` for everything about one that is set, both when a time is set for the first time or that is undone.

## Conventions

- Contracts are read-only copies of `contracts/*.ts` (`api`, `ai`, `constants`, `language`, `links`, `logic`, `problem-words`, `problems`), made by `scripts/sync-contracts.sh`.
- Type-only imports for anything used in a decorated signature (`isolatedModules` + `emitDecoratorMetadata`).
- Json columns are written only from `logic.ts` helpers or validated DTOs (`asJson`), and read through the parsers in `common/json-columns.ts`.
- What a DTO holds depends on who asks (emails, rehearsal answers, invite link). The mappers take the viewer, so a new endpoint cannot forget it.
- What a club admin should be able to look up later is written with `recordEvent(tx, …)` in the transaction of the change, only when something is really different. Kinds: `CLUB_EVENT_GROUPS`. No email address, no invite code, nothing a member wrote. Pass somebody it is about as `person`, never as `subject`: that leaves out whoever never signed in, and lets the clean-up find the name when the account goes.
- A show is over for its own admins a day after it began. One limit, in three shapes: `isOverForAdmins` (`contracts/logic.ts`, for the pages too), `notOver()` as a filter for shows, and `AccessService.planner` for a route that is only for planning (403 `show/over`). Never write the date comparison again.
- A change that takes a right away (a lower role, a show somebody is no longer in) does four things: `endAiChats(tx, …)` and, for the invitations this person sent, `lowerInvitationsOf(…)` or `lowerInvitationsToShows(…)` in the transaction, and after the commit `hub.disconnectMember(…)` and `logSecurity(…)`. A new date that makes a show over, or no longer over, for its admins does the first (only when it is over) and the third.
- Something that a person says about themselves and an admin may write for them (parts, a rehearsal answer, whether they can bring something) keeps who wrote it. The person's own save clears that. `choseParts(person)` answers whether parts are their own choice.
- Two links open `/join/:code`. The code of the invite link lets people in (`POST /join/:code`), the one for public posts lets them ask (`POST /join/:code/request`); `GET /join/:code` says which it is (`ask`). Each of the two answers the other code with the 404 of an unknown one. One exception: with the code for public posts, `POST /join/:code` still opens a place that the club keeps for this address.
- A new way into a club calls `takePlace` or `noteJoined`: the line in the history, and no request is left. A new way out that an admin takes calls `keepFromAsking`. What a request holds is read only for club admins (`JoinRequestsService.list`), and its event `join-requests` reaches nobody else.
- Free time has one address for everybody, the person themselves too: `workspaces/:workspaceId/members/:memberId/availability`. `AccessService.freeTimeOf` decides who may read and change it. `availability/changes` takes hours, not blocks: `{ add, remove }`, first `remove`, then `add`, all of it in one transaction or nothing. The same request twice changes nothing more, so it can be sent again after a lost answer. A time that is over is refused for everybody (422 `slot/in-past`). Every change goes through `AvailabilityService.write`, which notes in the same transaction what a helper changed (`free-time-help.ts`, invariant 12 in `DATABASE.md`). It reads the right in there too: the ids of helpers are in Json without a foreign key, so nothing else would stop somebody who has just left from being noted. `availability/agree` has no person in the address, because nobody agrees for somebody else. `availability/put-back` takes back what helpers changed and answers with an `undoId`; `availability/restore` makes the same changes again, with the names of those who made them. Both are such changes too (`apply`).
- An undo that the database cannot answer: `undo.keep(…)` after the commit, `undo.use(…)` around the transaction that brings it back, `undo.forget(…)` wherever the person (also from one show, by themselves), the show or the club goes, and `undo.outdate(…)` when the person has changed their own word since: bringing the old one back is then a 409. When an undo belongs to one person and holds words of others, as for things to bring and for a time that was set, `keep` takes their ids as well (`about`), so that `forget` finds them. `undo.outdateParts(…)` ends those of a club whose parts got other names, because they would bring back a part or a thing under its old one. Any other answer inside `use` ends the undo as well, except `limit/reached` and `rehearsal/duplicate`: somebody can make room. `forget` has an exception for an admin who removes somebody (`set-time` stays, it has the words of others too), and `undo.removeNote(…)` takes a deleted reason out of it. It leaves alone what the person changed about themselves, so their own undo still works. Full means full for the one who made the changes: their own oldest undo goes. One process only, like the live updates.
- One song is saved whole, with its version (`PUT …/songs/:songId`). A part goes from several songs in one step (`POST …/parts/remove`, `song-parts.service.ts`): the request says which parts in which songs and who was on them on the screen. If any of it is not true any more nothing is removed (409), so nobody loses a place that the admin did not see. An answer can get lost on a bad network, so the same request again from the same person is answered the same while its undo is kept, and changes nothing. What people have said about these songs is not touched, and counts again after `POST …/parts/restore`.
- A new route needs a row in `test/access.e2e-spec.ts`. The test fails when a route has none.

## Database online

With `DATABASE_URL=libsql://…` the server has no file of its own that stays. `database/online/` stands in the place of the adapter for a file; nothing else in the code knows, except what is named at the end.

- **Everything is copied at the start** into a temporary file (`copy.ts`), and every read uses that. All of it comes in one request, as it was at one moment, so that people who save meanwhile hold nobody up; where the answer is too large for that, in several, which begin again when somebody saved in between. Turso is asked for one thing only: saving. `hrana.ts` speaks its HTTP protocol, without a package.
- **A transaction runs in the copy first.** Before it ends there, all statements that changed something go to Turso in one request, as one transaction. If that is refused, the copy goes back too, and the person hears that nothing was saved. If the line breaks, the request is sent again: each save draws a number of its own, so it counts once, also when the line delivers it twice, and the server can see whether it was this one that arrived.
- **Only the database says no.** A refusal in its own form means that nothing is saved. Everything else, such as a timeout, a page of a proxy or an answer with a part missing, means that nobody knows, and then the server looks (`isSaved`). Only after a sure no does the page send a change again by itself.
- **One process saves.** The table `_lossify_writer` says which, and the number of the last save. Each save checks both. A process takes a new name each time it takes over, so nothing it sent before can count afterwards, however late it arrives. It takes over only from the one that it has just seen there, so a late request takes the database from nobody, and it gives the name back when it ends. A process that was overtaken saves nothing and shows nothing any more (503 `server-waking`), and takes over by itself after two minutes at the earliest: longer than a host leaves the old process running in a deploy. A process that only starts takes nothing over: the first request does. If it can't get the newest state then, it says that it is starting, rather than showing what may be old.
- **An older process after a migration** shows and saves nothing any more. If people still ask it a minute later, the newer one did not start: it ends, its host starts it again, and it works with the new tables (`onOutdated`, `main.ts`).
- **Whenever the copy could be wrong it is thrown away**: after an answer that never came, after a save by somebody else, after a COMMIT that failed here. That costs one trip and a moment.
- `reader.ts` keeps every answer of SQLite until the next save. After a change all open pages ask for the same.
- **A start that finds no database tries again**, with longer and longer pauses (`PrismaService`). It ends only where waiting can't help: a refused token, a migration that does not fit.
- **Migrations** run at the start, each in one request (`migrations.ts`). It refuses kinds of statements that could lose rows there.
- What people hear: `unavailable.ts`. 503 with `Retry-After`, and for a change `saved: "no"` or `"unknown"`. `ProblemDetailsFilter` writes it.
- **Background jobs** go through `BackgroundJobs.every(…)`, never through a timer of their own: online they wait until somebody has used the server for a minute, or a check of `/health` would take the database over.
- **Pictures** are rows of `_lossify_pictures`, written and read online and never copied (`picture-table.ts`; `picture-files.ts` for a file). `picture-budget.ts` counts every byte that leaves the process in a month (`common/bytes-sent.ts`), and stops the pictures before the plan of the host does.
- Who else knows: `PrismaService.online`, `realtime.module.ts` (ends the streams when another process saves), `system.controller.ts` (`/health` asks nobody), `client-for.ts` for the scripts.

With 512 MB and a tenth of a processor, as on the free plan of Render, a club of 65 needs about 200 MB, and a busy hour about 1 % of a processor (measured here, with the stand-in 70 ms away). The processor is what runs out: one request costs 3 to 10 ms of it. When 65 open pages follow a change, the last one shows it after several seconds.

A new statement in raw SQL works as long as it gives the same result twice: `random()`, `CURRENT_TIMESTAMP` and the like would be different online. Prisma writes none.

## Backstage pictures

`BackstageService` has the routes, `backstage-rules.ts` what can be seen and who may add, `picture-files.ts` the folder beside the database, `jpeg.ts` and `zip.ts` the two formats (no package for either). `backstage-home.ts` makes the row on Home and belongs to `scheduling`, which `BackstageModule` does not know. How long everything lasts is in `DATABASE.md`.

- **The device names the picture** (`PUT …/backstage/:pictureId`), so sending it again after a lost answer changes nothing. `isThere: false` says that it was deleted meanwhile. `DELETE` of an unknown id is no error: the picture can be on its way, and then a mark stays.
- **The one route with a body that is not JSON.** `FileFieldsInterceptor` reads it after the guards, into memory, with limits for everything. Then: right, `cleanJpeg`, files, and only then the transaction. That one reads the right again, because writing files takes a moment. If it refuses, the files go. A phone that falls silent half way loses its connection after 20 seconds (`EndsWhenSilent`), because the reading takes one of the four turns of that person (`fair-share.interceptor.ts`).
- `cleanJpeg` does not decode. It lets through only the segments that draw the picture and writes them anew. Anything that it does not know makes it no picture.
- **Files are read and written outside of transactions.** Nobody deletes them together with a row: the clean-up (`sweep`, at the start and every ten minutes) deletes what has no row. It writes in one transaction, because two processes or apps on one file wait for each other at every write.
- **What the browser keeps:** the files go out with `private, no-cache` and an ETag, everything else with `no-store`. So the browser asks each time, and the answer is 304 without reading the file, or 404 once the right is gone. Signing out sends `Clear-Site-Data: "cache"`.
- **News are braked** (`tellSoon`): the first picture at once, then one line in ten seconds for each show. Whoever sends one therefore loads the list again by itself. Deleting, undoing and keeping are told at once, without who and which.
- **Rates:** `GET …/:pictureId/:size` counts only in `pictures` (`common/rate-limits.ts`), because an album is hundreds of requests.
- "Last time here" (`lastShowHere`) is the only way to a picture of a show that the reader is not in. The list and the file go through it, nothing else does.
- What happens to a picture is not a line in the history of the club: it would tell who deleted one. The switch of the club is.
