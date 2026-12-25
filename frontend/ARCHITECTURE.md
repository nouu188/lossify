# Frontend architecture

Vite 8, React 19, TypeScript (strict), Tailwind v4, Base UI, Redux Toolkit with RTK Query, React Router 7, react-hook-form with zod 4, dnd-kit. How it should look and behave is in `DESIGN.md`.

## Folders

| Folder                   | What belongs there                                                                                                                                                                                                                                                                     |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `build/`                 | Vite plugin that puts a small script at the top of `index.html`: it sets the language and starts loading the right page, its texts and its data before React runs                                                                                                                      |
| `eslint/`                | Our own rule: no text for people outside `src/texts/`                                                                                                                                                                                                                                  |
| `public/`                | Icons, web app manifest and `sw.js`, the service worker                                                                                                                                                                                                                                |
| `src/contracts/`         | Copies of the root `contracts/` folder. Never edit them here                                                                                                                                                                                                                           |
| `src/app/`               | Store, router, providers                                                                                                                                                                                                                                                               |
| `src/app/api/`           | The API client (`base-api.ts`), one file of endpoints per area, cache tags                                                                                                                                                                                                             |
| `src/app/realtime/`      | The one event stream of a tab                                                                                                                                                                                                                                                          |
| `src/app/session/`       | Who is signed in, guards for routes, signing in again, signing out                                                                                                                                                                                                                     |
| `src/features/`          | Things that live outside a page: Lossify AI (`ai/`), answering an invitation by email and withdrawing a request to join (`invitations/`), the picture dock and full screen (`pictures/`), choosing a language (`language/`), connection state and the club in use, display preferences |
| `src/layouts/`           | The frame around pages: sidebar, bottom bar, header, account menu, command palette                                                                                                                                                                                                     |
| `src/pages/`             | One folder per page, with everything only that page needs                                                                                                                                                                                                                              |
| `src/texts/`             | Everything the app says, in Vietnamese and in English. See “Texts”                                                                                                                                                                                                                     |
| `src/components/ui/`     | Basic controls (button, dialog, drawer, field) on top of Base UI                                                                                                                                                                                                                       |
| `src/components/shared/` | Pieces several pages use: covers, posters, song rows, people, keys                                                                                                                                                                                                                     |
| `src/components/charts/` | The pieces of a chart: frame with question and answer, bars, columns, meter, table                                                                                                                                                                                                     |
| `src/components/states/` | Loading, empty, error, offline and conflict states                                                                                                                                                                                                                                     |
| `src/hooks/`, `src/lib/` | Small hooks and pure helpers                                                                                                                                                                                                                                                           |

A component starts in the folder of its page and moves to `components/shared` when a second page needs it.

## Data flow

1. A component calls an RTK Query hook from `app/api/endpoints`. There is no other way to the API, apart from the event stream and the AI answer stream.
2. `base-api.ts` sends a tab id with every request, turns errors into one shape (`ApiError`, from the `application/problem+json` answer), notes when the connection or the session is gone, and repeats failed reads twice. Writes are never repeated.
3. `useRealtime` holds one event stream per visible tab. An event only says what changed. `tags.ts` maps it to cache tags, and the queries on screen load again. Whenever a stream begins (`hello`), everything that an event can touch is loaded again, also who the reader is: the server closes the stream of a person whose role changed. The server says something at least every 10 seconds. After 16 quiet ones, or 8 without a first word, the tab takes the line for dead (Wi-Fi that hangs closes nothing), tries a new one, and says that it is offline while none answers. Loading ends after 15 seconds for the same reason: RTK Query loads nothing again while one question is still open. Before a lost stream is opened again, the tab reads `/me`: if the club is gone from it, it stops trying and loads everything again. On a fresh page this loads most answers twice, which is known and kept, because a page must never miss a change that falls between an answer and the start of the stream. Events that this tab caused are skipped, so a write names the tags it changes itself. The club's overview follows from everything: `base-api.ts` drops it after every write. After an event, its numbers, the charts and the history (`SLOW_TAGS`) wait up to 4 seconds, so that a busy evening does not count the whole club again for every tap.
4. Changes a person makes with one tap (sorting the setlist, moving a song in or out, likes, readiness, free time) show at once and are undone if the server refuses. Who plays what (`useCast`) also waits in line: one request at a time per song, so quick taps never overtake each other. If somebody else saved first, the change goes on top of theirs, up to five times in a row with a short random pause, so that two people can cast the same song together. `waiting-casts.ts` keeps a list that is read meanwhile from taking a tap back. An answer to a rehearsal goes out with the time and place that were on the screen (`asShown`): the server refuses it if they have changed since. An answer that a show admin writes down (`useSetAnswer`) works the same way in `endpoints/rehearsals.ts`. Its Undo calls the restore route: only the server still has the person's own words. So does the Undo of removing somebody from a show (`useRemoval`), of deleting a song (`useDeleteSong`) and of putting free time back (`usePutBack`), which works for 15 minutes. The Undo of adding people (`useAddPeople`) calls the take-back route, which leaves everybody in the show who has a part or an answer by now. A sheet that ends in a step with Undo offers it once more in a toast when it goes, also with Escape or Back (`useLeave`). The sheets about a person live in `PersonSheets` around the list, because the row may be gone while its sheet is open.
5. A refused write is always said, in a message that outlives the form or row it came from (`notify.refused`, `notify.failed`). `isRefusal` in `lib/problem.ts` tells a no to the reader from a thing that somebody else has deleted already: only the second may count as done. After a no because of the reader's rights, `base-api.ts` loads the pages again (`catchUp`), so that a button that is not theirs any more goes.
6. Edits of a song, a rehearsal or a show carry a version. If somebody else saved first, the form shows both and can put your changes on top of theirs (`ConflictNotice`). A tempo saved from the metronome (`KeepTempo`) goes on top by itself, and asks only if they changed the tempo or time signature too.
7. Forms keep unsent text in `sessionStorage` (`useDraft`), so a reload or a new sign-in does not lose it. Signing out removes drafts and saved setlists. So does signing in as somebody else on the same device: `useSamePerson` then makes every open tab leave its page. A saved setlist also goes when the list of shows or `/me` says that the reader is not in the show or the club any more (`forgetLineups`).

## Texts

Everything a person can read or hear is in `src/texts/<language>/<pack>/<area>.ts`, once in Vietnamese and once in English. How to say something is in `WORDING.md`. Vietnamese is what everybody gets who has chosen nothing.

```tsx
// src/texts/en/club/history.ts
olderCame: (n: number) => `${number(n)} older entries`,
// src/texts/vi/club/history.ts
olderCame: (n) => `Thêm ${count(n, "thay đổi")} cũ hơn`,

const t = useTexts("club") // the core texts alone: useTexts()
t.history.olderCame(20)
```

**A new text**

1. Find the area file of the page, or `core/common.ts` for words that every page uses. The English file is where the type comes from, so begin there; `tsc` then asks for the Vietnamese.
2. Write a whole sentence. Values go in as names, numbers and days, never as words or half a sentence. A form that changes (one or many, _you_ or a name, a missing value) is decided inside the function.
3. The grammar of a language is in its `words.ts` (`count`, `all`, `either`, `of`, days). Only the texts of that language import it.
4. A bold name or a link inside a sentence: `say` in `texts/say.ts`. The sentence stays in one piece.

**Look in `core` first.** `common` has buttons and the names of the pages, `shared` the answers to a rehearsal, how ready somebody is, what can be copied and what a page says when it cannot be shown, `units` amounts and lists of names that stand alone in a row (“12 bài”, “1 tiếng 5 phút”), `music` keys, tempo and the columns of a song, `needs` what is still open, `copied` the messages for the group chat.

**A function that writes words** and is no component gets the texts first: `needsOf(t, …)`, `memberName(t, members, id)`. Then it can be tested in both languages and never keeps an old one. `t: Texts` are the core texts, `TextsOf<"show">` those of a pack.

**Five packs.** `core` is on every page, `show`, `pictures`, `club` and `ai` come with the pages that need them. `useTexts("show")` has the core texts too. A page names its packs twice: in `router.tsx` (`lazyPage(load, "show")`) and in `build/first-screen.ts`. A sheet that opens later and has a pack of its own loads it together with its code (`features/ai/load-panel.ts`, `features/pictures/load-dock.ts`). Only the language in use is loaded; the build fails if texts end up in the entry file.

**Outside of React** there is `textsNow()` for core texts, called at the moment they are shown. ESLint refuses it at the top of a module, where it would keep the first language for ever.

**Days and times in forms** are plain: "2026-12-26" and "19:30", in the time zone of the club. `lib/read-day.ts` reads what somebody types as a day, `lib/clock.ts` what they type as a time, `lib/month-grid.ts` has the months. A field that opens a list or a calendar puts `CloseOnBack` in it, which needs a data router: in tests `createMemoryRouter`.

**Days and numbers.** On their own they come from `useFormat()`. A sentence gets a value and writes the day itself: `format.dayOf(iso)`, `format.when(start, end)`, `format.daysUntil(iso)` or `format.ago(iso)` (null: just now). Vietnamese has two forms, “Thứ Sáu 25/12” at the start and “thứ Sáu 25/12” inside, and only the sentence knows which one it needs. The names of weekdays and months and “21–27/12” are in `t.dates`. No `Intl` for days: browsers of different age write them differently.

**Messages of the server and of forms.** A refusal arrives as `reason` and `values`; `core/problems.ts` has the sentence for each. Schemas carry the same reasons in their messages, packed by `why()` in `contracts/problems.ts`. So show a field's message only through `<FieldError>` or `fieldMessage()`, and any other error through `notify.failed(error, fallback, { retry })` or `problemMessage()`. `notify.failed` leaves “Try again” out when the server has refused, because the same would be refused again (`mayWorkLater`). `detail` is English and is shown only on an English page.

**Switching** renders in place: nothing is mounted again, and what is typed or played stays. The choice is kept on the device (`Lossify.lang`, read by `index.html`) and in the account (`User.language`). `KeepLanguage` brings the two together: a choice made in this visit goes into the account, otherwise the account decides.

**What a club stores** (names of parts and sections, history values) is data and is never translated. In a sentence or a row the name of a part goes through `unbroken` (`texts/say.ts`), so that no line ends inside it. Only a club admin can ask the server to give the first parts the names of the other language (`pages/club/settings/part-names.tsx`). What a page keeps about a part while others work should hold its id, not its name.

**Tests** run in English; `inVietnamese()` from `src/test/languages.ts` switches one test. A function gets `en.core` from `src/test/setup-texts.ts` or `vi.core` from `src/test/languages.ts`. `texts/tests/catalogue.test.ts` compares both languages and knows the rules of `WORDING.md` that a machine can check. `forgotten.test.tsx` marks every text and lists what is on the page without a mark.

**Texts in the code** are refused by ESLint (`texts/no-untranslated`) everywhere but in tests.

## Views live in the address

What a tab shows (search, filter, the one open row, the picked to-do) is in its address, so Back, a reload and a link from the chat bring the same view back. Nothing else keeps it.

- `useViewParams()` gives `{ view, setView }`. `setView({ find: null, only: "songs" })` changes several names in one call, takes out empty ones and replaces the history entry. The names are in one type, `ViewName`. A page says itself which values it knows and ignores the others.
- `useViewText("find")` is for a search field: its text filters at once and reaches the address 300 ms later, or when the field is left.
- `useOpenRow("person", ids)` keeps one row of a list open without moving the row under the finger, and drops a row that no longer exists. `useLanding(open)` gives the ref for such a row, so that a link brings it into view.
- `TabbedPage` remembers the last view of every tab until the show or the club area is left. It also decides where a page starts: at the header, under the strip after a tab or a link to a view, and at the old place after Back.
- A link that opens a song passes `state={useCameFrom()}` (`SongRow` does). The song's way out (`useWayBack`) is then the same as Back.

Addresses other pages and messages may use: People `?find= &only=answer|songs|free|parts &person=<memberId>` (`find` takes a name or a part), Setlist (`/lineup`) `?todo=<key>` or `?only=mine`, with `?todo=unassigned&cast=1` to open "Choose who plays" at once, and its other view `/lineup/gear`, what somebody has to bring, Rehearsals `?answers=<rehearsalId>` (also a past one) and `?only=mine|all`, a new rehearsal `?songs=unplanned &at=<ISO time>` or `?view=hours` (the whole show, every hour of a week; a draft of its own), with `&week=<Monday>` for the week on show, Me `?week=<Monday>#free-time`, Club People `?find= &only=no-show|no-song|no-parts|invited`, with `&pick=all` to open with all of those picked, and `#requests` for who has asked to join. Pictures `?album=<id>` shows one album whole; one that is gone says so and shows the others.

Open to everybody, signed in or not: `/join/<code>`, `/login?returnTo=<address in Lossify>` and `/privacy`, the page whose address Google asks for.

Search (`use-people-to-find.ts`) uses the same addresses: `?person=` in somebody's next show, else `?find=` in the club. Whoever may see the club's list (`seesMembers` of `useSession`: club admins, and show admins until a day after their last show began) has it with one request. Everybody else has the lists of their own shows, at most five, merged by person.

## What needs somebody

`needsOf(t, overview, …)` in `lib/needs.ts` turns the overview into sentences with one action each, most urgent first. `canWait` says which may stay folded, `reply` that the reader's own answer is missing as well. The club's overview shows all of them, Home at most three (`needsOnHome`), so both always agree. A show's setlist says it in the same words and order: `buildTodos` takes them from `songsNeed`, `freeTimeNeed` and `gearNeed`. While a rehearsal is on, the poster on Home has its numbers and its button, and the list below leaves it out. Home waits for the overview at most a second longer than for its own data (`useShortWait`), then it goes without.

In a show, `people-open.ts` says the same about each person: no answer, no song, no free time, no parts. "No answer" is about one rehearsal, the next one that waits for answers (`nextToAnswer`), as on Home. `freeDays` counts free time by the rule of the overview. All of it is what people said themselves. Nothing grades them.

`lib/names.ts` has what concerns names: their order (`compareNames`, as the server sorts them), somebody who left (`memberName`), the name to greet somebody with (`givenName`), and two people of one name (`nameApart`). `lib/free-time.ts` says what somebody has told about a time, judged by the week from Monday to Sunday. `useShowOver(space)` says whether a show has been played. What its admins may do beyond it ends later, a day after it began: `isOverForAdmins` in `contracts/logic.ts`, the rule of the server. `useFreeTime` asks nothing after that and says `isClosed`; a planner that shows no best times is still there to correct a rehearsal. What the planner counts for every hour is in `planner/hour-counts.ts`: plain functions of one `Situation`, as `useConsequences` puts it together.

## Free time

One address has the free time of everybody, the reader's own as well, and the server decides who may use it. So there is one board: `FreeTimePanel` is the reader's on Me and in the welcome, and that of a `person` for an admin. `useSlots` shows a tap at once and saves one request after the other, also when the board is gone by then. A change names hours to add and to remove (`FreeTimeChange`); what is tapped while a request is on its way goes out as one with the next (`joinChanges`). It is saved whole or not at all, and sending it again changes nothing more, so it can be sent twice. What could not be saved waits in a message with "Try again" for as long as that is there, also on the next page: whatever is tapped after it is the later word about its hours and takes them out of it, and when nothing is left the message goes (`unsaved`). When the tab is closed, all that is still in line goes out at once, with `keepalive`. The answer has `help`, what others have changed and the person has not agreed to yet. Only the server knows it, so nothing about it is guessed while a change is on its way. `HelpedNote` tells the person. Putting it back is a route of its own (`usePutBack`): sent as ordinary changes it would lose who had helped, and its Undo would make their changes the word of whoever pressed it. A block longer than the server takes in one piece is sent in several (`inPieces`), which the server joins again.

The board of the panel is `HourBoard`, one week in the frame that the planner uses as well: `HourGrid` with `HourCell`, over the rows of `lib/hour-rows.ts` (`rowsOf`, `weeksAhead`). They take the hours as an argument. Hours outside `FREE_HOURS` get a row as soon as somebody has marked them, and a cell comes from two times on the wall clock, so a day with 23 or 25 hours is right. What a press means is decided without React: `stroke.ts` tells a finger that marks from one that scrolls, `free-hours.ts` has what a week takes over from another one and what Undo takes back (`wayBack`). The server joins what touches, so what belongs to a day comes from `byDay` in `lib/free-time.ts`, which cuts at midnight and leaves a late evening whole. `hour-blocks.ts` has what stands on the marked blocks, `helped-days.ts` the lines of the note. `use-painting.ts` listens on the window from the press to its end, because the cell under a finger may be drawn again meanwhile. From the moment a finger moves flat, it holds the page with a `touchmove` that is not passive: otherwise Chromium takes the end for a swipe and swallows the next tap. A second finger ends it, so the page can still be enlarged.

`FillFreeTime` stands around the whole app in the shell, not in a page: the first time that is saved can take away the line whose button opened the sheet. `useFillFreeTime()` opens it from anywhere with the people it is for, `FillFreeTimeButton` stands beside a reminder. The sheet closes when the page changes.

## Choosing who plays

Four places lead to one sheet, `CastDialog`: the setlist, its link from Home and Club, a row of the setlist and a person's songs. It goes through the songs one after the other by id, so a song that somebody else deletes is named before it goes on. Opened from a person (`instead`), it only asks who takes over, and one tap closes it. `PartLine` is one part of one song, also on the song page and in the sheet after somebody was removed. `Suggestions` has the names to tap, `CastPicker` everybody else.

The sheet notes who was on which part when it opened. `newOnParts` and `takeovers` tell who is new, and `TellThem` has a text for each of them and one for all.

## Who brings what

`/lineup/gear` is the second view of the tab Setlist (`SetlistViews`), a page and an address of its own. `TabbedPage` counts it as that tab: the tab leads back to the view that was open, and pressing the open tab leads to the songs. After a show that never had a list the switch is not there, and the address says so.

The server makes the list from the setlist and what admins decided, and sends it whole after every change. The page works nothing out again; `gearIsOpen` in `contracts/logic.ts` is for the moment until the answer is there. `saveGear` in `endpoints/gear.ts` is the only way to change it, from the list and from Home: every change shows at once, goes out after those before it, and stands on top of any list that arrives meanwhile, so no answer takes a later tap back. A change is a plain function of the list (`gear-changes.ts`) that may run twice. One that is refused takes only itself away. Each says what the page showed (`seenOf`: the people, the venue and the day), and the server refuses it when somebody else was faster or the show has moved. Undo is a route: only the server still has the answers of others.

Rows never move while somebody works on them. `useGearOrder` settles the order when the page opens and when the day begins; what is new goes to the end, and what comes back by Undo gets its place again. The reader's own things stand first, but not those they can't bring, then what nobody brings, for members too. Once the show is over it is the server's order. Who is offered comes from `gear-people.ts`: those who play it in the setlist, then those who can, each time whoever carries less first. Nobody is offered for an amp, because the app does not know who owns one. After a choice the keyboard goes on as in the casting sheet (`focusNextPlace`), after a thing is taken off in the row beside it.

Nobody hears of a choice from the app. So `to-tell.ts` keeps whom the reader has chosen while the app is open, by reader and show, until they have shared or copied a message (`onSent` of `CopyButton`).

`isBringDay` in `lib/gear.ts` turns the list into boxes to tick, from the start of the day everything has to be there until the show is over. On Home a thing stands in one place (`useGearToBring`): what to pack from the day before, else the question, else a line beside the later rehearsals. An answer stays where it was given for that visit.

## Inviting

`lib/invites.ts` answers two questions for every page: is there a link that works (`workingLink`), and who can help (`adminsToAsk`, only admins who have signed in).

Both links of a club have the address `/join/<code>`, and the server says in `JoinPreviewDto.ask` which one it is: null lets people in, else they can only ask. `JoinPage` shows what it is for this reader, `AskPage` has everything about asking. While somebody waits, the page asks again when it comes into view and once a minute, and opens the club only after `/me` knows it (`AlreadyIn`). After a no it asks again only when it comes into view. What was typed stays as a draft until they are in, so whoever withdraws to correct something finds the form filled in.

Signing in happens on the page itself (`SignInBox`, also on `/login`), and "Use a different account" stays there (`useSignOut(next)`). When Google gives no answer after its button was pressed, the box says what else there is.

`lib/in-app-browser.ts` knows by the user agent whether the page is inside Facebook, Messenger, Instagram, Threads or Zalo. Then `OpenInBrowser` takes the place of the box and Google's script is not loaded. Its address is built from the code or from `returnTo`, never taken from the address bar, where these apps add their own. `wayOut` has the links that open a browser: on Android `intent://`, on iPhones `x-safari-https://`. The second is not documented by Apple, Instagram and Threads do not get it, and all of them have "Copy link" beside it. None of it has been tried on a phone yet; the list for that is in `backend/README.md`.

For club admins, `JoinRequests` stands above the members. An answer takes its rows out of the cached list at once, because the rows left over decide where the keyboard goes on. The list is drawn only for a club admin and from `currentData`: RTK Query keeps the last `data` when a query is skipped, and with it the names after somebody has lost the role. `PostSheet` writes the post and keeps its text as a draft.

Who waits for a club can withdraw in three places, all with `WithdrawButton`: on the page of the link, on `/no-club`, and on `/app/me` for somebody who is in another club (`MyRequests`). The last two come from `/me`, so they work after the club has replaced the link.

`public/share-card.png` (1200 × 630) is the picture of every link in a chat or a post. `backend/src/common/page-card.ts` puts its address into the page.

## Pictures

The server has albums, each with the ids of files in Google Drive or of one folder. The browser gets the pictures from Google itself, always through `drivePicture` in `contracts/links.ts`: small ones for the squares, a sharp one for the dock. Nothing comes from Google before a picture is about to be seen: `useNearness` watches the squares of all albums with one observer and lets each go again when it is far away.

`useAlbumPictures` says what is in an album, for the page, the dock and the box after adding, from one answer. `GET …/files` lists a folder and is only asked when the server has a key (`listsFolders`). `google` means that Google's own view stands in (`DriveFrame`); its frame has no referrer and `credentialless`, which React only writes for `true`. At most two folders are looked up at once, for the page and the box together (`useTurns`), because the server takes four requests of a person at a time. A later `google` never takes away pictures that are already shown (`merge` in `endpoints/pictures.ts`), a later `closed` does.

Whether a picture can be seen at all is only known by loading it: `probe.ts` does that for up to three pictures after adding, before the page offers to tell the chat.

`usePictureDock().open({ spaceId, from, driveId }, pressed)` opens the dock from anywhere in a show. `from` has only ids (`DockSource`), and `useDockedPictures` finds what they stand for in the same answers as the page. The sheet music of a song opens there only when its link says that it is a file (`sheetFileOf`): `open?id=…` can also be a folder or a document, so it stays a plain link. Its state lives in `AppLayout`, in memory, for one visit: it is not in the address, because a link leads to an album and not to what somebody had open beside it. Its code and texts load when a page with albums has nothing else to do, like those of the sheet for adding (`onceLoaded` in `lib/`). Without a connection a press on something whose code is not there leaves the page alone and says so.

`useOverEntry` puts an entry into the history for what lies over the page (the dock below `lg`, full screen everywhere), so that Back takes only that away. The entry has the address of the page and shares its `scrollKey`, by which `AppLayout` tells `ScrollRestoration` where the page was. After a reload such an entry opens nothing.

`PictureFrame`, `WholePicture`, `useZoom` and `useSwipe` know nothing of albums: a picture is `{ id, small, sharp, mark }`, and rows above and below come from outside. What shows pictures from elsewhere builds on them.

Taking pictures off has an Undo for 15 minutes (`useTakeOff`). `recent-removals.ts` keeps its ids for this visit, so that "Add pictures" can still offer it when the toast is gone. An undo that the server refuses because the show is full stays there: it works once somebody has made room.

## Messages for the chat

Lossify tells nobody by itself. `lib/chat-messages.ts` chooses the text, `core/copied.ts` has the words and `lib/chat-links.ts` the addresses in them. The message is in the language of whoever copies it. `<CopyButton what={t.shared.send.reminder} text={…} />` or, in a menu, `sendMessage(text)` under `sendLabel(t.shared.send.reminder)` hands one over: the share sheet on phones, the clipboard elsewhere. The text has to be ready before the tap, because browsers refuse to share after waiting for anything.

## Loading and offline

- Every page is its own chunk (`lazyPage` in `router.tsx`). React, the router, the store and the icons are separate files, because they change rarely. Base UI is not: a page loads only the parts it uses.
- zod is kept out of the shell, the AI panel and the setlist. Limits and lists they need are in `contracts/constants.ts`, which has no imports.
- `sw.js` keeps the app's files, never an API answer. A setlist opened in stage view is stored on the device, so stage view works without a connection.
- The players of YouTube, SoundCloud and Spotify load only after a person taps play. Pictures and Google's view of a folder load only on the tab Pictures, or when somebody opens the sheet music of a song.

## Sound

- `lib/metronome.ts` hands the clicks to the audio clock a little ahead and reports each one when it is heard. The picture and the numbers follow these reports and no timer of their own, and a click never renders the page (`useMetronome` gives `BeatSwing` a ref).
- Without sound, or if the browser refuses it, the same count goes on by the clock of the page.
- `audioOutput()` in `lib/audio.ts` is one output for the whole tab. Every use of it needs one `releaseAudio()`: a few seconds after the last one it goes to rest, which saves battery and gives phones their silent switch back.

## Security

The page runs under a strict Content-Security-Policy that the backend sends (`backend/src/page.ts`). A new outside address, inline script or player needs a change there. Text from people is always rendered as text: no `dangerouslySetInnerHTML`, no links or markup in AI answers. Links that people add show where they lead (`linkHost`). See `SECURITY.md` in the root folder.

## Tests

Vitest with jsdom, next to the code. Pure rules shared with the backend are tested in `contracts/`.
