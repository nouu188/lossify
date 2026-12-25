# Lossify interface: "Tờ nhạc" (song sheet)

Every show and every song has a printed cover, after the hand-drawn Vietnamese song sheets of the 1950s to 1970s: two or three flat inks, one bold drawing, one line of fat lettering. The interface around the covers is a plain music stand: white, or ink-navy at night. Covers carry the character; the stand stays out of the way.

Product facts live in `../PRODUCT.md`. Tokens live in `src/index.css`. What the app says, and with which words, is in `WORDING.md`; it wins over the examples in this file. When this file and the code disagree, fix one of them.

## Principles

1. **One big cover per screen.** Home, a show, a song: each has one ink poster. Everything below it is calm rows on the plain page. Never put two posters on one screen.
2. **The next thing first.** Each page answers one question before anything else: Home "what is next and am I ready" (and for whoever runs a show: what does it need), Setlist "what do we play and who plays it", Rehearsals "when do I have to be where", a song "how do I sing this".
3. **One tap for frequent things.** Reply to a rehearsal, set readiness, play a song, like an idea: no dialog.
4. **Rows, not cards.** Lists are rows separated by space or a hairline (`divide-y`). Boxes are only for things that float (dialogs, menus) or need setting apart once on a page (`rounded-xl bg-muted p-4`).
5. **Say it in words.** Colour and icons repeat what the text already says. Plain words, short sentences, sentence case, the outcome in the button ("Add to setlist").
6. **Customisable by the people who use it.** Covers (ink and motif), theme, setlist view, running order, their own key.

## Colour

Never write a colour value in a component.

| Token | Use |
| --- | --- |
| `background`, `foreground`, `muted`, `muted-foreground`, `border` | the plain stand |
| `ink-field` (utility) | a surface printed in the cover's ink; sets text and focus colour too |
| `bg-ink`, `text-on-ink`, `text-pop`, `text-ink-text`, `ink-tint`, `ink-mark` | the ink, type on it, the second ink, the ink dark/light enough for text on the page, a 12 % wash, a 20 % wash for something as small as a day |
| `primary` | solid buttons. Follows the ink in scope, so a show colours its own buttons |
| `success`, `warning`, `destructive`, `info` and `*-text` | status only, always with words |
| `chart-*`, `on-chart-*` | charts only, see Charts |

`data-ink="lacquer|turmeric|jade|indigo|rose|leaf|plum|slate"` on any element puts that cover's inks in scope for everything inside. `InkScope` does this for a part of a page and for the dialogs, sheets and popovers opened from it, which stand elsewhere in the document. The show layout and the song page already use it. All pairs are measured at 4.5:1 or better in both themes.

## Type

- **Phudu** 800, the only weight there is a file for, through `font-poster` (capitals only): page titles `text-title`, section titles `text-section`, poster titles `text-poster`, big numbers. Never for people, song titles in lists, keys ("Am" would read "AM"), paragraphs, buttons or labels.
- **Mona Sans** for everything else: body 16 px, secondary 14 px (`text-sm`), never below 12 px, except the initials in a small avatar (10 px), which only repeat the name next to it. Weights 400, 600 (`font-semibold`), sometimes 500.
- No monospace, no `tabular-nums` (its zeros are slashed), no small capital labels above headings, no middle dots between facts: use a comma, a new line or a column.
- Vietnamese capitals carry stacked marks: line height never below 1.06 for one line, 1.12 for several.

## Shape and space

- Covers and posters have cut corners (`rounded-cover`, 3 px). Buttons are pills. Inputs `rounded-lg`, floating surfaces `rounded-xl`.
- Page gutter 16 px on phones, 32 px from `md`; max width `max-w-6xl`. `Page` and `TabbedPage` provide it: a tab adds no horizontal padding.
- More space above a heading than under it. Sections are 40 to 56 px apart.
- `pb-dock` at the end of a page keeps room for the phone navigation (`Page` and `TabbedPage` already have it). Each place in it is as wide as its word needs, so that five fit in both languages. Ask is the last one, a button between links, and from `md` up it is in the sidebar, under Search. Nothing floats over a page, with three exceptions: the Ask window from `md` up, the picture dock below `lg`, and the line at the lower edge that says there is no connection (`OfflineBanner`), because at the top it would push the page down and up again. Somebody opened the first two on purpose and can go on using the page beside them. They stand at the bottom right, because names and titles stand at the left. A page without the navigation (the planner, stage view, the camera) has no Ask.
- The way back stands at the top left (`BackLink`): a chevron and the name of the place it leads to, without "Back to".
- A page with tabs opens at its header. Pressing a tab shows its content right under the strip, and so does a link to a filter, a person or a rehearsal. Pressing the open tab clears its view and goes to its top.

## Motion

- Things that move or resize use the springs `--ease-spring`, `--ease-drop` (a dropped row), `--ease-sheet`. Colour and opacity use `--ease-standard` with `--duration-fast` (120 ms) or `--duration-base` (180 ms).
- One authored moment: a poster's drawing prints into register (`.plate`, `.plate-2`), the first time it is seen after the app was opened (`useFirstPrint`). On the way back it is simply there.
- Controls animate their colours, never `transition-all`: their size would lag behind when the layout changes.
- The header slides away when a tab is pressed while it is in view. After that, tabs change without moving. A row that somebody taps stays under their finger, whatever closes above it.
- A name that gets another answer glides to its group in 180 ms (`useGlide`). The keyboard goes on with the next name of the old group, and stays with a name that is "Late", because the time stands next to it.
- No entrance animation on lists or pages, nothing loops except signs that something is loading and a metronome that somebody started, nothing animates on a keyboard shortcut or a frequent action. Reduced motion is handled globally in `index.css`.

## Shared pieces (`src/components/shared`)

| Piece | Use |
| --- | --- |
| `InkPoster({ cover, footer, low })` | the page's poster (`low` for pages where the work starts under it); actions go in `footer`, with the button variants `ink`, `ink-outline`, `ink-ghost`. Where large text leaves no room, the drawing goes and the words stay |
| `SheetCover({ cover, title, meta })` | a whole cover, for grids of shows |
| `CoverThumb({ cover, size })` | `xs` 24, `sm` 40, `md` 52, `lg` 80 px, in rows and menus |
| `InkScope({ ink })` | a part of a page in the inks of a cover, with everything that opens from it |
| `CoverPicker` | choose ink and motif, with a live cover |
| `SongRow` | any song in a list, its title in up to two lines. On a phone the key stands at the end of the title and the line under both has the whole width, so that a part such as “Acoustic guitar” stays in one piece. In a very narrow row the cover makes way, unless a play button lies on it (`keepCover`) |
| `ToneShift`, `KeyName` | every musical key, with drawn sharps and flats |
| `TempoMark` | every tempo: “♩ = 92 4/4”, with a drawn note; nothing at all when there is none |
| `BeatSwing` | the beat of a running metronome; `fan` is the large one of the song page |
| `ReadinessMark`, `ReadinessPicker` | how ready someone is |
| `ReplyButtons` | the three answers by themselves, also on a poster (`onInk`). One row from 360 px on in both languages; only large text breaks it. Beside a date they start under the date (`besideDate`) |
| `RehearsalReply` | Coming, Late, Can't come; says "Tam Lê added your answer: Coming" until the person answers |
| `DateStub`, `PersonStack`, `MemberAvatar` | dates and people |
| `PartsPicker` | what somebody can play, for yourself or, as a show admin, for somebody who has not said it yet. Every tap is saved |
| `PartsChips` | the same chips in a form that is sent later |
| `Setting` | one switch in a list of settings |
| `SearchField({ label })` | narrows down a list on the page, from `SEARCH_FROM` (9) entries on |
| `DateField` | every day that somebody chooses. Written as the app writes days, opens the app's own month (`MonthPicker`), and can be typed |
| `TimeSelect` | every time that somebody chooses, on the 24-hour clock. `end` makes it the end of something: later times only, each with its length |
| `HourGrid`, `HourCell` | every week by the hour: one's own free time and the planner's table. One tab stop, the arrow keys, the days always in sight |
| `WeekSwitch` | which of the next four weeks, above such a grid |
| `PageHeader`, `Page` | pages without tabs |
| `TabbedPage({ header, label, tabs })` | a show, the club: the header scrolls away, the strip of tabs stays |
| `EmptyState`, `PageState`, `QueryState`, `ConfirmDialog`, `PendingButton`, `CopyButton`, `FieldError`, `ConflictNotice` | states and forms |
| `ResponsiveDialog({ title, footer, step, wide })` | a dialog on a laptop, a sheet on a phone. Title and buttons stay in view, what is between them scrolls, and a line above the buttons says that there is more. On a screen too low for its text (the variant `tight`) everything scrolls together. If the same sheet goes on with something else, `step` names it and the new part starts at its top. `wide` has room for a week of free time |
| `BackLink({ to })` | the way back, at the top of a page that has no tab of its own |

Icons are lucide, 16 to 20 px, `aria-hidden` when a label stands next to them.

- "One of these" is a grey box in which the choice stands out: `ToggleGroup variant="segmented"`, or the same look on radio buttons. Pills are for filters.
- The buttons of a dialog or sheet stand side by side (`dialog-buttons`): the way out first (Cancel, Keep it), the main button last and at the right, also when it deletes something. Without room for both they stack, with the main button on top. In the code the way out always comes first.
- "Me" is the page about oneself and "Appearance" the choice of light and dark, in the menu and on the page. The assistant is called "Lossify AI" where it is explained and set, and "Ask" where it is opened.
- What makes something begins with a verb or "New", never an article: "New show", "Add song", "Add part", "Add section". What copies a message names it: "Copy the invite link", "Copy the new time", "Copy a reminder".
- A spoken name (`aria-label`) begins with the words on the screen: "Needs Bass, choose who plays in Về Ăn Cơm".
- The main button of a tab is at the right, on a phone beside the heading. Filters and copy buttons follow below. A menu of a section stands in the column of the menus of its rows.
- A show has five tabs, always in this order: Setlist, Ideas, Rehearsals, People, Pictures. Their words are short, so each tab takes a press beyond its word, up to the next one.
- What a table hides at the right fades out, and a button above it says how much there is: "3 more parts".
- In the setlist table the name over a column of people is the button that removes it (`PartHeading`), in every section and as large as the cell allows. Its cross takes no room. It shows while the pointer is anywhere in that section of the table, on a touch screen always, and always on a column that was only opened with "Add part". A part in use is never removed by the press itself: a question comes first. Screen readers and the keyboard have these buttons once, in the first section.

## Who plays what

- Whoever gives out parts sees the empty places first, each with up to three people who can play the part, those with the fewest songs in front. One tap puts somebody there, and the keyboard goes on to the next empty place.
- In a sheet a part that has its people is one line of plain text with the word "Change". How ready somebody is stands on the song page and with the person, not where parts are given out.
- A part that a song does not need is removed where its people are chosen: "Remove this part from the song" stands last in that list, under a line, away from the people. Taking the people off is something else: the song still needs someone then. A column that was only opened closes at once. One that songs use lists these songs and who is on the part, removes it from all of them or none, and Undo brings everything back. A question about a single song names it once: below stands only who is on the part.
- To replace somebody, start at the person: "Replace Minh An" offers the same names, and one tap is enough.
- At the end, "Tell them" has a text for everybody who is new on a part, and one for all of them.

## Who brings what

- It is a view of the Setlist, not a sixth tab, because it follows from the songs. The switch "Songs | Gear" is the first thing on both, at the same place, with the main button at the right.
- One row is one thing: what it is needed for, then who brings it. A name to choose is an outlined pill, a name that is chosen a filled one with the answer behind it. What the reader brings or is asked for stands first, then what nobody brings, for members as for admins. "Nobody yet" is the only coloured text.
- One tap chooses a person, or says that the thing is at the venue. The app tells nobody, so a box at the end has the message to copy as soon as somebody was chosen, and keeps it until it was used. On a phone the message with "Undo" never lies over the next button.
- A no is read by admins only. Members see that one more person is needed, and can take the thing with one tap.
- On the day a row is a box to tick and nothing else to decide: read standing, with one hand, what nobody brings on top, then person by person.

## Choosing a time together

- A rehearsal without a time has no date block, on no page. It is named after its songs, and stands above the rehearsals that have a date. Its times are lines of text, so nobody takes one for an appointment.
- One look for the question, in the show, on Home and under a rehearsal that gets a new time (`TimesQuestion`): each time with the same three answers. The one that was given has its sign, a darker edge and a light tint of the page's own colour: there can be eight on one page, and only the button that sets a time may be loud. One tap answers, the same tap again takes it back. Nothing folds or moves under the finger, and an answer shows before the server has it. The times keep the order in which the reader first saw them until they leave the page.
- "Use my free time" says "can come" to every time that lies in it. To be free at other hours is no "no", so the rest is a second press, below the times. In the place of a button that was used stands what it did, as a line of the same height that takes the focus, so a second tap does nothing.
- Below the question stands who sees the answers. Members read who can come by name, and only numbers for late and can't come. Whoever runs the rehearsal has the names one tap away, and under each time what would fall apart.
- One press sets a time. There is no "are you sure", because Undo stands in the box that says what was set, for as long as the page is open, beside the message for the chat. Only a missing place is asked for first. The focus goes to that box, and the page stays there.
- On Home the first question is open, the others are one line each. What somebody has answered stays where it is for that visit. There a time can only be set when nobody would be missing; everything else needs the page where it says who.
- A rehearsal that has a time keeps it until a new one is set, and the block under it says so first. For whoever runs it "Keep this time" stands there at every moment. It asks first only when others have answered the new times, because those answers go.
- What somebody suggests for a rehearsal that is set is for whoever runs it. Nobody else sees that there is a wish, and the reader's own has "Take it back".
- When a rehearsal got longer and people have to answer again, the question says so and from which length to which.
- In the tab, "Choosing a time" and "Planned" are headings of one size, and the name of each question is one step smaller. From two questions on, a button leads down to the rehearsals that have a date.
- When a row goes, the focus goes to the heading of its list. A link to one that is gone says so above the list, and a link to one that does not need the reader shows all of them.
- In the planner "Set the time now" and "Choose together" stand above the length. Then the same two ways to a time have boxes to tick instead of one choice, in the table every chosen time has its frame, and pressing one of its hours, or half hours, takes it off. Where two of them overlap, the one that begins later goes, so the press that chose a time takes the same one off. The week on show stays. All that is chosen stands in one list below, with what is wrong with each, and a time that others have answered goes only after a question.

## A rehearsal that is on

- From 15 minutes before the start until the end it stands on top of Rehearsals for whoever runs the show, needed or not. It is read standing, at arm's length, with one hand: "Now", how many come, what falls apart without the others, the song that is planned for this minute.
- The current song has `ink-tint`, the word "Now" and `aria-current`. Its times are a plan and say so. Songs that are over fold away.
- Every name is a button to write down what somebody said by voice, on any rehearsal that is not over. The answer names who wrote it. Nobody writes a reason for somebody else, only a time for "Late", picked from a list.
- Free time at other hours is not a no: the planner says "marked other times" in plain text and keeps amber and "can't make it" for their own no and another rehearsal at that time.
- "Marked other times", "Hasn't marked that week" and "Hasn't marked free time" (`lib/free-time.ts`) are not "can't". Say what is known, never what it might mean.
- Where a reminder about free time has names, "Mark it for them" stands beside it, for whoever sent their times in the chat instead. It opens the board of the page Me for these people, one after the other. The board says who marked what is on it, or that nothing is marked in this week. In an open row of the People tab the same button always stands under the summary, whether the person has marked anything or not. Two people of one name are told apart by what they play, or by their email address (`nameApart`). The person reads which times were added or removed, on Home and above their own board, and agrees or puts them back with one press.
- The planner has two ways to a time, always in the same place: the best ones as a list, and every hour of a week as a table with the number of people who are free. Looking never chooses: another week, or the arrow keys, leave the chosen time alone. Below it stands who has marked nothing in that week, with the reminder and "Mark it for them" for exactly these people. The reminder names the week and leads to it, and speaks to everybody instead of naming them when all of them are missing.
- In that table a number says who is free for the whole hour, or for half of it where the hour is open, the frame is the chosen time, the bar at the side a rehearsal that is planned already, a dot nobody. The tint is the one of the charts, on one scale for all weeks.
- Whoever comes for the hours lands on them, with the keyboard at the heading above. Day, time and how many are free stay in sight, on a phone in the bar at the bottom.
- Free time is marked on a board of one week: days across, hours down. The rows with a name (All day, Morning, Evening) mark all their hours at once, are pale when only some are marked, and have a dot, so that one sees they can be pressed. An hour at the left opens its two halves for the whole week, as two ordinary rows, and closes them again. An hour in which somebody has had a half since last week is open from the start; a half that comes from elsewhere while the board is on show moves no row, it is drawn to scale. The hour is a button without a frame: the hint names it, and a small ⌄ stands in the row that is pointed at or was pressed last. The rows below make room in 180 ms. A press on a date opens the exact times, for quarters and for the same times on several days.
- A finger that goes sideways marks one row, and one that goes up or down scrolls the page. A mouse marks a block. It is saved once, when it is let go. What one more tap takes back has no message, everything else has one with Undo, which takes back only that change. If it could not be saved, that message goes, and the one with "Try again" stands there alone.
- On the board nothing moves under a finger: a line or a button that comes with the first tap stands below the cells, or has its place from the start. When the last tap settles what others had changed, a quiet line keeps the place of the note until it is off the screen.

## Pictures of a show

- One place for all of them, the tab Pictures: an album for each folder and for each paste of links, the newest on top. They stay in Google Drive, and every album leads there. A word that something was removed also says that it is still in Drive.
- Up to three pictures stand whole, side by side and equally high: a poster is not recognised by the square in its middle. From four on they are squares, and a long album shows its first rows and a button for the rest.
- With a key of the server a folder looks like every other album. Without one, or when Google does not answer, Google's own view of the folder stands in the same place under the same heading, with one line that says so.
- Whoever sees no picture is told what to do in the words of Google Drive, exactly as they stand there (`texts/google-words.ts`), and an album that cannot be seen still has its way to Drive for admins, because only there it can be shared. A member reads whom to ask, and has no button that would be refused.
- An album without a name goes by its day. A second one of that day has a number, “(2)”, and the first keeps its name.
- Adding is one field for any number of links. It says at once what it found, what it left out and why, and names the links it cannot take. Afterwards one box says what else there is to do: tell the chat, or share the pictures in Drive first. It stands over the albums; when the pictures went into an album that was there, it stands in that album, under its name. Undo is always in it, and it comes into view by itself.
- **The dock** (`features/pictures/picture-dock.tsx`) holds one picture while the reader goes on using the page: on a phone across the bottom, on the navigation; from `md` in the corner; from `lg` as a column beside the page. The same buttons stand in the same order everywhere, and turning the page moves none of them.
- It stays from page to page within a show. Below `lg` it folds to its bar when another kind of page opens, because there it would lie on what that page is for. On a phone on its side there is room for the bar only.
- It has neighbours. A page ends higher (`--dock-below`), a toast on a phone stands on its bar (`--dock-lift`), and a video of YouTube stops when the dock would lie on it, because nothing may (`--dock-covers`). From `md` Ask opens in the same corner: until `lg` the dock is away while Ask is open, from `lg` Ask stands beside the column. The planner and stage view have none, and it is never printed.
- What is open is marked on the page (`aria-current`) and stays in view. The page keeps its place when the dock comes, folds or goes.
- Escape and × close it, and below `lg` Back does too. The focus goes back to the picture that was shown last. Full screen is one press on the picture; Back and Escape lead from there to the dock and not out of the page.
- Full screen (`picture-frame.tsx`) is always dark, because a picture of a stage is. Arrows, swipe and double tap work as in the gallery of a phone, and each has a button as well.
- The sheet music of a song opens in the same dock and goes along from song to song. There it is as wide as the dock and is read from its top.
- A picture that did not load says so in its own place, with "Try again" and the way to Drive. The others are not touched by it.

### Sorting them together

- Two words on purpose: "Sort together" on an album asks everybody, "Sort pictures" is doing it. The section stands over all albums, and its buttons keep their places from the first picture to the last; only which one is solid changes. As long as nobody has begun, that is the message for the chat, for admins.
- The sorting page is like stage view: a page of its own, always dark, without navigation. One picture, whole, and two buttons under the thumb. **The buttons decide, a swipe never does:** everywhere else it only turns the page. Nothing on it moves from one picture to the next: the line above the picture has its room, whatever it says, and after 40 pictures the buttons stand at the same place with other words. Once everything is seen there is only one.
- Nobody can answer about a picture they have not seen. The buttons work a quarter of a second after it was painted, so the second tap of a double tap does nothing. They keep their look meanwhile. When a picture takes longer, its place says so, and after three seconds the buttons look off, as they do whenever something else has to happen first, like a connection. After fifteen it offers a new try, and the picture may still come by itself.
- The way out leads to where people came from, also “Not now” and Escape, and Back never opens the page again. Escape first makes an enlarged picture whole. People who are not in the show never come to its tab.
- Whoever answers "Skip" for the first time reads that the picture is still in Drive. Back shows the picture before with what was said about it, and either button goes on.
- On the overview a list has twelve pictures, on a phone six: the albums stand under it.
- Numbers on the page Pictures are live, its lists are not: a square never moves away under a finger. A button under the squares says how many more there are, and leads to the first new one.
- Whoever stopped in the middle reads how many of their pictures are left, beside the button that goes on with them. Nobody else sees that.
- A page without pictures says whose pictures it is about, what is the matter and one way on. It thanks only those who have sorted in this visit, and tells people from outside the show nothing about chosen pictures, for they cannot see them.
- A closed album is named in the section in one sentence. How to open it stands with the album, once. "Try again" does the same in both places.
- What waits says why: "You're offline" only when this device has no connection. Otherwise it is Lossify that cannot be reached.
- In the lists a show admin moves a picture on the full screen, with the switch between it and the row below. It stays there until they turn the page. For members the bin is a flag that writes a message: nothing is stored about who asked.
- Originals come 20 at a time, because a browser cannot say what arrived. The sheet says how many are left on this computer and asks people to count.

### Backstage

- What people take themselves has one row, "Hậu trường", and it looks the same in its two places: on Home directly under the poster while something is on, and in the tab Pictures always, after the sorting and before the albums. The pile and the words are one button and show what is new, else the album. "Take a picture" stands at the right, on a computer "Choose pictures" at the same place. In the album's own page the button stays where it was in the row.
- The row says one thing at a time, the most urgent one (`row-line.ts`). Whoever may add none, and sees none, has no row. Once it is on Home it stays there until the page goes, also when the last new picture has been looked at.
- **The camera** is the third page that is always dark, after stage view and full screen. The picture, the line and the keys stand at the same places before and after the shutter. Only the paper appears round the picture, and the solid button takes the place of the shutter.
- A print is flat paper (`--paper`, `--on-paper`), the same in both themes: no shadow, no tilt except in the little pile, no tape, no handwriting.
- Nothing that people see leaves the device without a press after they have seen it. The press names what happens, "Let everyone see it", and does nothing in the first moment after the shutter, so that a double tap sends nothing. Whoever goes away without a decision is asked once, in a toast that says which pictures it means, and finds them there when they open the camera again. While other pictures fill the screen, sorting or full screen, the toast is away: its button would seem to be about those.
- The line under the picture always says who will see it, also beside the box "Keep" or a remark about files, and afterwards what became of it. Three lines are kept free for it, and a long name of a show is cut, so that nothing moves. When the network is away it says that the picture waits, and nobody has to do anything. On a full day it says how many went and that the others go tomorrow.
- Several pictures lie under one note. "See 3 pictures" on the first of them opens all of them in full screen, and there each can be left out, with Undo.
- One that could not be sent has "Try again" in full screen, at the place of "Keep".
- In full screen a tap on a backstage picture is always the next one, and after the last one it closes. The bin is there for everybody: with a question before the picture of somebody else goes, and with Undo. "Keep" is for admins, over the bottom row, and in it on a low screen.
- Over a dark page with keys at the bottom, a toast stands at the top.

## Tempo and metronome

- The tempo stands next to the key on the song page, in stage view and on the setlist (in front of the people where large text leaves no room for a column), as it is printed above the first bar of a song sheet. Not in the setlist on the screen, the ideas or on Home: nobody picks a song by its tempo there.
- No tempo is no news: the place stays empty. Only the song page says so, with the way to find it.
- The metronome is for finding a tempo by tapping along and for practising with it. Trying another tempo changes nothing for others until a show admin saves it.
- Below `lg` it stays folded behind one button, so that who plays what is not a long way down. The same button then says "Stop the metronome": a second tap in the same place always ends the sound.
- A song with a recording has one play button, the round one under the drawing. A tap on the drawing starts it as well.
- It takes turns with the recording: starting one stops the other. Tapping works while the recording plays. Tapping over a running count silences it, and it comes back in on the beat of the taps.
- The note swings and arrives exactly on the beat, so people see the next beat coming. It follows the clicks of the sound and no clock of its own.
- On stage it is silent, without a setting for it. A second touch or turning the page stops it. Its place is reserved at rest, so nothing moves when it starts.
- Only the small numbers light up, never a surface: above 180 beats a minute that would flash more than three times a second. With reduced motion the note stays still and the numbers still step. Screen readers hear that it started and stopped, not every beat.

## Charts

Pieces live in `src/components/charts`, drawn with plain HTML. No chart library.

| Question | Form |
| --- | --- |
| how one whole divides | `SplitBar`: one bar as wide as its place |
| who or what has how many | `BarList`: rows with a bar from the left, all on one scale, 8 rows and the rest behind `FoldButton` |
| how it went, week by week | `ColumnChart`: columns with an axis if they have parts, lower ones with the number on top if not |
| which day and hour | a table with a tint in five steps; the hours before and after anybody can are one row each |
| how much of a limit is used | `Meter` |

All of them are framed by `ChartFigure`, and `Segments` draws the parts of a bar or column. `tones.ts` gives every meaning its token: `chart-step-1` to `-5`, `chart-count`, `chart-late`, `chart-no`, `chart-none`, with `on-chart-step-*` for a number on top. Fills carry `chart-mark`, so they survive printing and high contrast mode.

- One question for each chart, as its heading. Under it the answer: a headline in poster type and a sentence, both computed from the numbers. The picture is the proof. Then what to do about it, if anything. With nothing to draw there is no empty picture, only the reason and the next step.
- Jade is a yes in five steps: free, can do it, learning to ready, coming. Indigo is a plain count. Turmeric is late, lacquer can't come. An empty outline is a missing answer or a missing person. A new colour has to keep its distance for colour-blind people and 3:1 on both backgrounds.
- The legend is also the readout: all numbers together at rest, one column or row while somebody points at it, taps it or moves there with the arrow keys. No floating tooltips: on a phone a finger would cover them.
- Lengths are exact, also for small numbers and with the gaps between parts. A part too narrow for its number leaves it to the legend and the table.
- Every number can be read without pointing: on the bar, or in the table behind "Show as table". A chart that is a table needs no switch.
- Say in one short sentence what a number counts and whom it leaves out. Numbers are never rounded up. The running week or month is striped (`chart-stripes`), called "Now" and in the table "so far".
- Charts help to plan. They never rank who answers late or practises little.
- Nothing grows or slides in. While another range loads, the old picture stays and dims.

## Between two shows

- When nothing of the reader is ahead, Home stays warm: the poster is their last show, with the songs they were on, and "What's next" has the one step that helps. A club admin starts the next show, everybody marks free time or chooses parts if that is still missing.
- What is over is a memory. It asks for nothing: no answers, no practice, no readiness, no empty places. A show is over once its day has passed (`useShowOver`). Then its pages have no solid button, to-do or reminder, and planning a rehearsal first asks whether the show has another date. Show admins can still correct everything.
- Two exceptions, both for its pictures: the solid button on the poster of the show leads to them, where stage view was before, and sorting them has a solid button while pictures are left.
- A poster offers only what works: a show without songs has neither stage view nor a printed setlist, and its Setlist tab says how to begin instead of showing empty columns.
- On Shows the last three keep their covers while nothing is ahead. Older ones are rows.
- While nothing is ahead, the poster of the last show on Home leads to its pictures, if there are any, and to sorting them while some are left. While something is ahead, the first row of the past shows does, for two weeks after that show.
- An invitation to another club stands on top of Home, not only on Me. Below it stands what an admin has changed in the reader's free time. Both are there whatever Home is about.
- On a phone the songs of the next rehearsal stand above the later rehearsals, unless one of those waits for an answer or clashes with another. Which comes first is decided once per visit.
- "Later rehearsals" and "Also needed" say what follows. A heading is never only "Then".

## Search

- People, shows, songs. It finds whoever the reader may see anyway: the whole club for whoever runs a show, else the people of their own shows, also of those that are over. Everybody is there once, with their shows, and leads to their own row.
- On a phone the second line has what tells two results apart, so that no name is cut short.

## The Club area

- Overview answers "what needs me now". The poster has the most urgent thing with its one action, on the day of a show what to open. Beside it the next four, then the rest by show. What can wait stays folded while something else is due.
- One need, one place: two rehearsals at the same time are one line with the one to move, and nobody is reminded to answer for a rehearsal that has to move. Free time is asked for once, whatever number of shows it is for.
- If the reader's own answer is missing too, "Will you be there?" comes before the reminder for the others.
- A show row has three facts, songs, practice, rehearsal, and each opens the place where it can be changed.
- A new club sees three numbered steps instead, and Charts leads to the same next step. Without songs ahead, Charts says why it is empty. A chart without a single number is a sentence, not an empty frame.
- Charts plan: the best time opens the planner with that time filled in, "See who doesn't have a song" opens the list of these people.
- History is a list of sentences by day. Names are bold, in `<bdi>`, and never part of the sentence's own words. It cannot be edited, and says so. While nothing is written down, it says what will be here and has no filters.
- Who runs only some shows gets "your shows" in every sentence, and nothing about others, not even a number.

## Inviting

- There are two links. The invite link lets in whoever opens it, so it is for the group chat. The link for asking to join only sends a request, so it is for a public post. The poster on People has the first, "Write a post" the second, and a club admin never has to choose between two addresses.
- "…" stands beside the link that it changes, on the poster and in the sheet of the post.
- The link in a post stands under the text, in a line of its own that cannot be edited away, and is in every copy. It goes on with the first copy, not when somebody has a look. A post is copied on phones too: it goes into another app, not to a person.
- Requests stand on top of People while somebody waits, in rows like those of members, because that is what they become. "Accept" is on the row, the rest in its menu. The name is never cut off: the given name comes last, and by it the admin knows who asks. "Accept all" asks once, says how many are not in view, leaves out whoever has to be looked at twice (the name of somebody else, or removed before) and says so. "Decline all" asks too, although there is an Undo: once that message is gone, these people are kept out for two weeks.
- Nobody is told by Lossify. So after accepting there is a message to copy and "Add to a show" under the rows, as long as the page is open. The rows can be long, so the usual message at the edge of the screen says who was accepted and where to look. Whoever posts it later finds it in "…" beside the link of the post.
- Whoever opens a link decides on that page and signs in on it too. What they have asked is there again under the same address, and on Me for somebody who is in another club.
- Google lets nobody sign in inside Facebook, Messenger, Instagram, Threads or Zalo. There the page has only the way out, and all of it fits a phone of 360 × 640 without scrolling.

## Fields, dates and times

- No picker made by the browser: no `<input type="date">`, `type="time"`, `type="number"` or `<select>`. They look different on every device and write dates in the language of the browser.
- Everything that holds one line has the same height, corner and surface (`components/ui/field.ts`), and everything that opens from it the same surface, shadow and row height. The list or the month stands under its field, above it near the lower edge.
- A field with a mistake has a frame of 2 px in red, so that it is seen beside the frame of the focus. That one is as dark as the text and never in the ink, because the ink of a show can be red. Buttons and everything to choose from keep their focus in the ink.
- The month looks like the one beside the rehearsals: weeks from Monday, today underlined, the chosen day full of the ink, a day with a rehearsal still to come tinted (`ink-mark`), the show day as its cover. Past days are quieter and can still be chosen. "Today" is there only when today is not in sight.
- Nothing moves under the finger: the arrows stay where they are in every month. The month has as many rows as it needs, and where it hangs above its field always room for six.
- The name of the month opens the twelve months of the year in the same box, and the arrows go by year then. From the open month, a day next autumn is four presses away.
- With a mouse the caret stays in the field while the month is open: "26/12", "26 12", "2/1/2027" or "26 Dec" can be typed, and the month follows. Typing behind a whole date starts a new one. Without a year it is the next such day, or the one that was up to 30 days ago. What is no day stays in the field with a word about it, and 31/2 says what is wrong with it.
- A finger gets the month alone, never the keyboard as well. Where the month fits neither under nor above its field, the page moves the field up first (`field-place.ts`). If that is not enough on a small phone, the month lies over the field and says its name. It never stands beside it.
- What opens never hides the label of its field: upwards it starts above the label.
- A list of times shows about seven of them and opens with the chosen one in the middle. The rows at its ends are cut through their figures, which says that there are more. In a list of quarter hours or finer the full hours are bold, because that is what the eye looks for. "19", "1930" or "19:30" goes there, also while the list is closed.
- An end that the form would refuse is not offered. One that has become impossible stays in its field and says so when the form is sent.
- Under a date stands how far away it is, not the date once more.
- Escape, Back, a press beside and a swipe close only what is open on top, never the form behind it, and never press what lies under the finger. Every wrapper in `components/ui` does it by itself (`useLayer`, `keepBehindList`): dialog, drawer, menu, list and popover. Two things are left to Back: the window of the quick answers on a computer, which stays beside the pages, and a picture on the whole screen, which has its own entry in the history (`hasEntry`). A button that goes back by itself uses `stepBack`, so that nothing that is just closing holds it up.

## Nothing flickers

What is on the screen moves, goes or changes its colour only when somebody asked for it or when it is something else now. Slides, sheets and the one print above are wanted.

- **The page always has the same width.** Its scroll bar is always there where it takes room: on a short page, while a page loads, behind every dialog and menu. It has the colours of the app, and its strip gets as dark as the page beside it. One place does this for all of them, “The page's own scroll bar” in `index.css` with `lib/hold-page.ts`: no dialog hides the bar or holds the page itself. Only the background of `:root` moves with it: a variable or an inherited colour there restyles the whole page for every picture and makes slow phones stutter. Only pages that fill the window have none (stage view, the camera, sorting).
- **The page behind a dialog, sheet or menu stays where it is**, for the wheel, a finger, the keys and the steps of the focus. What opens inside a dialog stays with it (`OverPageContext`). Only somebody who takes the scroll bar itself moves the page, on purpose: putting it back made it tremble. The page also stays when something closes: the focus goes back without scrolling, and a picture on the whole screen moves it only when another picture is open by then.
- **What is known stays** while it is asked for again. A placeholder stands only where nothing is known, after 400 ms and then for at least 300 ms (`QueryState`, `useDelayedPending`). Two waits one after the other count as one: whoever has waited already sees it at once (`hasWaited`).
- **What belongs together comes together**, at most a second later (`useShortWait`). No number, name or button that is only a guess stands there meanwhile.
- **A tap shows at once** and never goes back for a moment, only when it is refused.
- **A movement goes one way.** What gets taller or shorter starts from the height it had, never from less.
- **A dialog goes as it came**, also one that is drawn only while it is open (`ui/leaving.tsx`). While somebody types in a list with a search field, it keeps its height (`SteadyBox`, `isSearching`).

## Behaviour that must hold

- WCAG 2.2 AA: visible focus, 44 px touch targets (24 px minimum on desktop; the two answers over a picture 56 px; the exception is below), names on icon buttons, focus returns to its trigger, live regions for results that appear elsewhere, headings in order, one `h1`.
- The one exception to 44 px: a single hour in `HourGrid` is 39 × 32 px on a phone of 360 px. With 44 px the board would be 168 px longer, and a wrong tap costs one more tap. On the board for free time the rows with a name and the dates are 44 px high and are the large way to the same. Nothing else may take this as an example.
- Works at 360 px without sideways scrolling, and with 200 % text. What depends on the size of the text asks its container (`@max-[18rem]`), not the screen: only the first grows with the text. Buttons wrap, drawings and small faces make way, the day of a rehearsal stands above it instead of beside it, and no word breaks.
- What people type can be a link of 100 letters. It breaks instead of widening the page: `wrap-anywhere` on the text or on the box around it.
- A menu gets its width from `w-*`, never from `min-w-*`, which would ignore the edge of the screen.
- Undo instead of "are you sure" when the action can be undone. Confirm only what cannot, or what takes other people's work along, like an album they have sorted, or a part that several songs have. Removing somebody from a show shows first what that leaves empty, because the same sheet then goes on with who takes over. If it leaves nothing empty, it just happens. For 15 minutes the person stands on top of "Add people" as "Just removed" and comes back with their songs, because the message with Undo is gone after seconds. It is the same with pictures, on top of "Add pictures".
- An empty place takes one person with one tap, wherever it is filled. "Choose several" is there for two guitars. In the song form people are ticked, because nothing is saved before the form is.
- A rehearsal that is still ahead is cancelled, one that is over is deleted. Both words mean the same step, but only the first is news for the people who are needed.
- One solid button at a time: the most urgent thing to do. While an item of "Still to do" has it, "Add song" is an outline. What can wait stays folded on a phone, such as the running order in the planner.
- A filter such as "No songs 2" says what is missing and offers the one thing that helps all of these people: a reminder for what they can do themselves, a button for what only a show admin can.
- Going back returns to where people were: same search, same filter, same person open, same place on the page. From stage view, the camera and the sorting page too, and from the last two the keyboard goes on from the button that opened them (`useFocusAgain`), and the page is there without a connection. After a rehearsal is saved, and from a later rehearsal on Home, the list opens at that rehearsal (`?answers=`).
- Messages for other people (a post for the public: see "Inviting"): the button says "Share a reminder" on a phone and "Copy a reminder" elsewhere, never "Send" or "Notify". Afterwards "Copied. Paste it into a message to send it." or, after sharing, nothing. One person is greeted by their given name. Several are greeted as "everyone", and the names it is about follow in full, because given names repeat. A message never has a reason, somebody's own note or their readiness in it.
- A toast's button stands next to the text while there is room for both, and moves under it otherwise. When somebody signs in or out, all of them go: the next person must not undo what the last one did.
- Errors say what happened and what to do, next to the field or in a toast. "Try again" stands there only when the same can work in a moment, not after a refusal (`notify.failed`). Text someone typed is never lost (`useDraft`).
- Empty states say what will be here and give the one next step.
- Dates through `useFormat()` (club time zone, 24-hour clock).

## Do not

Gradient text, blur or glass, sparkle icons, coloured side borders, cards in cards, grids of identical cards, eyebrow labels, arrows on buttons, badges for things that are not a state, fake paper texture, third-party artwork, emoji as icons.
