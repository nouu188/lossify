# Lossify AI

A chat that looks things up in the club's own data and prepares changes. It never writes: a person applies each
change, with their own permissions, through the same service method as the rest of the app. Without a key, or when a
club leaves it off, everything else works the same. The key belongs to the person who runs the server: a club that
somebody started in the app cannot use it, or switch it on, until `yarn club:ai "<club name or id>" on`. An admin of the
club still decides after that. `yarn club:list` shows the ids and which clubs may use it.

## One message

1. `POST /workspaces/:id/ai/runs` → `AiRunsService.prepare` checks membership, server key, whether the club may use
   it (`Workspace.aiAllowed`), club switch, personal consent, daily and monthly limits, and takes the person's only
   slot. Whatever fails here is normal problem+json.
2. `NameGuard` (`ai-names.ts`) replaces names in the message with codes. The day, time zone, language of the app and show
   on screen go into the first message, and again only when they change.
3. `runLoop` (`ai-loop.ts`) streams from the model, runs the tools it calls and asks again until it is done. When
   the input of a tool is not JSON it asks again, as one more step, as long as nothing was shown yet.
4. Before each tool `aiAllowed`, the club switch, the session, the chat and the person's rights are read again. When the
   AI is off by now, the person has left the club or signed out on all devices, or their chat was ended because they
   lost a right, the answer ends as `stopped`. Otherwise `AiToolsService` checks the input with zod and calls the read
   or propose tools, which use the existing services as the caller. Results are JSON with codes, at most 40,000
   characters.
5. Codes in the answer become names again on their way out. At the end the chat, the audit row and the suggestions are
   saved in one transaction.

The transcript is append-only and sent back unchanged, which keeps it cached and valid. It always ends in a state the
next message can follow: no unanswered tool call, also after an abort or error. A new chat starts by itself when the
model, the prompt or a tool changed, after 20 messages or 150,000 characters, when the provider rejected the chat,
when somebody in it has since opted out, or when the person who asks has lost a right since (`endAiChats` in
`common/ai-chats.ts`): what was read for it may be more than they may see now. A show that they ran and that is over
since the last message counts as a lost right as well (`lostShowSince` in `ai-runs.service.ts`), although no row changes
at that moment. `PROMPT_VERSION` is a hash, so there is nothing to raise by hand.

**Suggestions** store the exact input, the version it was made for, and expire after 15 minutes. Applying checks the
permission, claims the row (two clicks apply once), checks the version, then writes. If the show changed meanwhile the
suggestion closes with 409 `ai/proposal-closed`; if the write fails for another reason it is open again.

**Tempo**: the AI reads a song's tempo and time signature, and a song from an earlier show brings them along. No tool
takes a tempo as input, because the AI cannot hear and a guess would end up on the setlist.

## Language

The model answers in the language of the question. The app adds which language it is in, for a question that does not
show it: the one on the screen (`language` of the run), else the one of the account, else Vietnamese. The cards of
suggestions come from `common/texts.ts` in that same language and are stored that way. The rules for the model, the tools
and what they return are always English, so that there is only one version to keep right; the prompt lists the Vietnamese
words the app uses for a setlist, a part or a key, so that an answer speaks like the page around it.

## What the model provider gets

People are sent as P1, P2… and everything else only when an answer needs it.

| Sent          | What exactly                                                                                                   |
| ------------- | -------------------------------------------------------------------------------------------------------------- |
| The chat      | What the person wrote and the answers so far                                                                   |
| The person    | Whether they are a club admin, the show on their screen, and a hash instead of their id                        |
| The club      | The day and its time zone, places used for rehearsals                                                          |
| The app       | Whether it is in Vietnamese or English                                                                         |
| Shows         | Names, dates, places, sections, running order                                                                  |
| Songs         | Titles, artists, keys, tempos, lengths, how many like them, whether there is a recording                       |
| People        | Who is on which part, what they can play, keys that suit them, who sings many songs in a row                   |
| Rehearsals    | Times, places, songs, who is called; for show admins who answered yes, late or no, for others their own answer |
| Choosing time | The times, the last day to answer, whether the person asking has answered; nothing about the others            |
| Free time     | The five best times with how many are free and who is missing, and who marked no free time at all              |
| Readiness     | Counts for each song; for the person who asks, what they said about their own songs                            |
| Who opted out | How many, and "a member who opted out" where one of them has a part                                            |

Never sent: emails and pictures of members, their names (see the known gaps), anything else about people who opted out,
who asks to join the club or that anybody does, notes, links, also those to pictures, that a show has pictures or that
people sort them, what somebody brings to a show, recordings, what people wrote with a reply, database ids, invite codes
and tokens.

Nor that people take backstage pictures: no picture, note or number of them reaches a tool or the model.

The best times come from the free time people marked, in steps of half an hour. The blocks themselves stay here, but a
question about one person ("When is Linh free?") sends the times when P2 is free, which is nearly the same. Only show
admins and club admins get an answer to it, and show admins only until a day after the show began. After that the check
of a show and the plan for a rehearsal go on without free time.

A name is replaced when it means exactly one member, with or without accents. One that fits several members becomes
"someone called Linh". Song titles and other club text only lose whole names (two words or more), because "Nàng Thơ" is
a song and not a member called Thơ.

A name of somebody whom the app does not show to the person asking (they share no show, and the person cannot read the
member list) gets a code that stands for the written words only: no tool knows it, and the answer shows the words as they
were typed. So nobody can learn from an answer who is in the club or what their full name is. For the same reason an
address becomes "[email removed]" unless the person asking may see it, as club admins do.

Text that looks like a code, such as the medley "Liên Khúc P2" or a room "P5", is
sent with a dot ("P.2") and gets its own spelling back before anybody sees it or it is saved.

Known gaps: everyday words typed in lower case ("mai", "minh") are read as words; a given name between other
capitalised words ("Put Linh On Bass") is read as an artist or a title; a member whose whole name is one word is not
found in titles; nicknames, phone numbers, bare site names ("site.vn") and names of people outside the club, also of those who ask to join, are
sent as typed. Somebody who opts out
while another person's answer is being written is left out from the next message on.

## Limits

One answer at a time per person, 6 steps, 12 lookups, 90 seconds, 6 suggestions per answer, 1,000 characters per
message. An answer also ends when its chat passes 300,000 characters. Messages per day and tokens per month come from
the environment, and one person can use at most 20% of the month. Provider problems (`busy`, `spend-limit`) do not use
up a message. Tokens read from the cache are recorded but do not count towards the month. When an answer is stopped,
the provider has not said yet how much it wrote, so the text that was shown is counted instead, one token for every two
characters.

Both limits count what a person used with their account. Leaving the club and joining again, deleting the history or a
restart of the server gives nothing back.

Kept: chats 30 days, audit rows 180 days without any text, except the text of a reported answer when the person agreed
to share it. Purged at start and daily. Deleting the history removes chats, suggestions and reported text for good. The
audit rows stay, with the time, the model, the tools and the tokens, and no longer say which member they belong to. For
the limits they keep the id of the account for 35 days; after that nothing in them points to the person.

When somebody's account is deleted, their name is not searched in chats and reported answers of other people. It goes with
them: 30 days after the last message of the chat, 180 days after the answer.

## Environment

`ANTHROPIC_API_KEY` (none = off), `AI_MODEL`, `AI_BASE_URL` (tests and demos), `AI_DAILY_MESSAGES`,
`AI_MONTHLY_TOKENS`. Set a spend limit in the Claude Console as well: the limits here are only as good as this code.
When that limit is reached the provider answers with a plain 400, so people see `failed` and not `spend-limit`.

## Testing

- `npx jest src/modules/ai` for names, codes and the event stream.
- `yarn test:e2e test/ai` runs the whole feature against `test/helpers/fake-anthropic.ts`, a scripted server that speaks the
  real streaming format. After every test all requests are searched for names, emails, ids and links.
- `npx tsx scripts/fake-ai.ts` is a stand-in for demos without a key. It is a script, not a model: it knows four questions
  in Vietnamese and English, and its answers are recorded with the model name `scripted-demo`.

## Not covered

- No test talks to the real API, so the quality of answers, the prompt's rules (no ranking of people, no lyrics), its
  Vietnamese and the real cost are unmeasured. Try the prompt by hand with a real key before turning the AI on for a club.
- The limits live in one process: a second API instance would allow a second answer at a time.
- A crash in the milliseconds between claiming a suggestion and writing it leaves it marked as applied.
