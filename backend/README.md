# Lossify backend

NestJS 11 API on Prisma 7 with a SQLite file database. No database server, no Docker. The same server can also keep its data online, at Turso: see "Database online" below.

## Run it

```bash
# Node 24 (nvm use 24) and yarn 1.22
yarn install                  # also runs prisma generate (postinstall)
cp .env.example .env          # DATABASE_URL=file:./dev.db, DEV_LOGIN_ENABLED=true, DEV_LOGIN_CODE=lossify-dev
yarn db:migrate               # creates dev.db from prisma/migrations
yarn start:dev                # http://localhost:3000/api
```

`yarn db:seed` fills the database with a demo club that has used Lossify for a year: 24 members, two shows ahead and four past ones, songs with recordings, rehearsals and replies, free time, and a history. It deletes every row first. The club writes Vietnamese; `SEED_LANGUAGE=en yarn db:seed` gives an English one (`prisma/seed-texts.ts`).

## Scripts

| Script | What it does |
|---|---|
| `yarn build` | `prisma generate` + `nest build` into `dist/` |
| `yarn start:dev` / `yarn start:prod` | watch mode / run `dist/main.js` with `NODE_ENV=production` |
| `yarn lint` / `yarn lint:fix` | ESLint and Prettier: check only / correct the files |
| `yarn test` | unit specs (`src/**/*.spec.ts`) |
| `yarn test:e2e` | the whole API against its own SQLite file, security tests included |
| `yarn test:online` | the same tests with the database online, against a stand-in for Turso on this computer (`scripts/fake-turso.ts`) |
| `yarn db:migrate` / `yarn db:deploy` | `prisma migrate dev` / `migrate deploy` |
| `yarn db:seed` | demo club; deletes every row first. `SEED_LANGUAGE=en` for English |
| `yarn db:reset` | drop, migrate and seed. Never on production, and only for a file |
| `yarn db:move --from <address> --to <address>` | copies a database, with its pictures, from a file to Turso or back. Compares everything at the end. Deletes nothing, and the new place has to be empty |
| `yarn db:try` | asks a new database at Turso whether it does what Lossify needs. Changes nothing that is in it |
| `yarn club:create "<name>" <admin email>` | starts a real club with one admin and no invite link |
| `yarn club:list` | every club: id, name, people, shows, start, last sign-in |
| `yarn club:delete <id>` | says what would go; with `--yes` it deletes the club and everything in it. Accounts stay until 30 days after their last sign-in, or longer if they are in another club |
| `yarn club:ai "<name or id>" on\|off` | lets a club use the AI key of this server, or takes that back. Clubs from `club:create` may use it; clubs that people start in the app may not until you say so |
| `yarn club:demo "<name or id>"` | says what it would add; with `--yes` it fills the club with a season of shows to present Lossify with: real songs, invented people. It only adds. `--remove` takes all of it out again, also with `--yes` |
| `yarn db:backup` | `VACUUM INTO backups/lossify-<YYYYMMDD-HHmm>.db` (safe while running). Online: everything into one such file, the backstage pictures too |
| `../scripts/sync-contracts.sh --check` | fails if the copies of `contracts/*.ts` drift |
| `node ../scripts/check-advisories.mjs` | known security problems in the packages of both apps |

## Production checklist

One small server is enough: Caddy (or another proxy) does HTTPS, one Node process serves the page and the API, SQLite is a file. Examples for both are in `deploy/`. The reasons behind each point are in `SECURITY.md`.

The server checks these itself and refuses to start when one is wrong:

- `NODE_ENV=production` (`yarn start:prod` sets it) and `DEV_LOGIN_ENABLED=false`
- `APP_ORIGIN=https://<your-domain>`, and `https://` for every entry of `CORS_ORIGINS` (normally empty)
- `COOKIE_SECURE` not `false` (leave it unset)
- `DATABASE_URL` is set, and with a database online `DATABASE_TOKEN`. With `HOST=0.0.0.0` and the page somewhere else (no `WEB_DIR`), such a server also needs `ORIGIN_SECRET`
- `GOOGLE_CLIENT_ID` is a client ID (it ends with `.apps.googleusercontent.com`), and `PRIVACY_CONTACT` does not look like a key. Everybody can read both

The rest is on you:

- [ ] `GOOGLE_CLIENT_ID=<your OAuth web client id>`, with `https://<your-domain>` as a JavaScript origin. Without it nobody can sign in. Publish the Google app ("In production"); in testing mode only listed people get in. Google asks for the address of a privacy page there: `https://<your-domain>/privacy`
- [ ] Read `/privacy` once yourself: it says what the app stores, and you are the one who promises it. `PRIVACY_CONTACT=<an email or a name>` is whom people ask to see or delete their data. Without it the page sends them to an admin of their club, and the server warns at the start
- [ ] The log of the server holds network addresses and ids of accounts, so keep it for 30 days at most. With systemd: `MaxRetentionSec=30day` in `/etc/systemd/journald.conf`, for the whole machine
- [ ] Build both parts: `yarn build` here, `yarn build` in `frontend/`, then `WEB_DIR=../frontend/dist`. The server sends the page with its security headers. Restart it after every build
- [ ] `HOST` stays `127.0.0.1`, so that people reach the server only through the proxy. In a container, or with the proxy on another machine: `HOST=0.0.0.0`, `TRUSTED_PROXY=<address of the proxy>`, and a firewall that lets only the proxy in
- [ ] Exactly one proxy in front, and it replaces `X-Forwarded-For` (Caddy does)
- [ ] Its own user account for the server. `chmod 600` for the settings file, `chmod 700` for the folder of the database and the backups. New files are private already
- [ ] `DATABASE_URL` on a disk that stays. `yarn db:deploy` before each start
- [ ] `yarn club:create "<club name>" <admin email>`. That person signs in with Google, is asked to join the club, and is its admin from then on. There is no invite link yet; they make one under Club, People
- [ ] Decide who may start clubs. By default everybody who can sign in and is in no club yet can (200 clubs, 20 new ones a day). For a server that belongs to one club: `CLUB_SIGN_UP=closed`
- [ ] Nightly `yarn db:backup`, copied to another machine. Do not copy the `.db` file by hand while the server runs: recent changes are in the file next to it (`.db-wal`). To restore: stop the server, delete the old `.db-wal` and `.db-shm`, then put the backup in place. Backstage pictures are not in it, see "Backstage pictures" below
- [ ] Only for Lossify AI: `ANTHROPIC_API_KEY`, a spend limit in the Claude Console, and a decision about sending member data abroad (`src/modules/ai/README.md`)
- [ ] Only for folders in Lossify's own gallery and for sorting them together: `GOOGLE_DRIVE_API_KEY` ("Pictures from Google Drive" below)
- [ ] Never `yarn db:seed` or `yarn db:reset`. The seed refuses production and any database with a Google account in it; `db:reset` drops every table before anyone can refuse
- [ ] Once a month: `node ../scripts/check-advisories.mjs`, then update what it names

## Database online

For a host without a disk that stays, such as a free one. `deploy/ONLINE.md` leads through it step by step; `render.yaml` in the root of the repository is what Render sets up. How it works inside: "Database online" in `ARCHITECTURE.md`.

- `DATABASE_URL=libsql://<database>.turso.io` and `DATABASE_TOKEN=<its token>`. No token in the address: addresses end up in logs. The server makes the tables itself at its first start and changes them by itself with a new version.
- **One server for each database.** While a new one takes over (a deploy), the old one can save nothing any more, and people see "Lossify is starting" for a moment.
- Whatever somebody changes by hand on the page of Turso is seen only after the next start. The scripts `club:*` and `db:backup` can run while the server does; after a `club:*` that changes something, the server fetches everything again by itself within ten seconds.
- When Turso does not answer, or a limit of its plan is reached, people go on reading and are told that nothing can be saved.
- `FIRST_CLUB_NAME` and `FIRST_ADMIN_EMAIL` make the first club while there is none, for a host without a terminal. Until its admin has joined, a changed value corrects it at the next start. Afterwards they do nothing.

| Variable | For a host in front and little to spend |
|---|---|
| `ORIGIN_SECRET` | at least 32 characters. Only requests with it in the header `x-origin-secret` are answered, except `GET /api/health`. All others get an empty 403. The host that sends the page adds it. Then `x-vercel-forwarded-for`, or `x-real-ip`, is believed, and `TRUSTED_PROXY` is not used |
| `STREAM_SECONDS` | how long one connection for live updates lasts (1,800). Shorter than the host in front allows, so that it ends with a goodbye and the page opens the next one at once |
| `COMPRESS` | `true`: the server makes its answers smaller itself |
| `SENT_MAX_MB` | what the host lets this server send in a calendar month, in MB. All that it sends counts. From 70 % on only small backstage pictures go out, from 84 % on none, until the first of the next month, so that the rest of Lossify goes on. `0`: no limit |

Try it here, without an account:

```bash
npx tsx scripts/fake-turso.ts ./dev-online.db 5599 70      # 70: milliseconds of each trip
DATABASE_URL=http://127.0.0.1:5599 DATABASE_TOKEN=stand-in-token-1234567890 yarn start:dev
```

## Environment

All keys with their defaults are in `.env.example`. Worth knowing:

- `APP_ORIGIN` is the address people open. Calendar links are built from it. Outside production every `http://localhost:<port>` and `http://127.0.0.1:<port>` may call the API too, so several frontends work with one backend.
- `DEV_LOGIN_ENABLED` / `DEV_LOGIN_CODE`: developer sign-in, only while `HOST` and `APP_ORIGIN` are this machine. To show the app to somebody else on your network, use Google sign-in.
- `COOKIE_SECURE`: the cookie is `__Host-lossify_sid` when on, `lossify_sid` when off. `SESSION_TTL_DAYS`: a session ends after this many days without use (30), and always 180 days after the sign-in.
- `REQUESTS_PER_MINUTE`, `WRITES_PER_MINUTE`, `ANONYMOUS_WRITES_PER_MINUTE`, `GOOGLE_SIGN_INS_PER_MINUTE`: limits for one person, or one address without a session. The defaults fit a club of 200 behind one campus address.
- `PRIVACY_CONTACT`: stands on `/privacy`, readable for everybody who opens the page. Better an address made for it than a private one.
- `CLUB_SIGN_UP`: `open` (default) or `closed`, then only `yarn club:create` starts clubs. `CLUBS_MAX` and `CLUBS_PER_DAY` (in 24 hours) count every club on the server and stop floods; one person can try five times an hour. When they are reached, look with `yarn club:list` and make room with `yarn club:delete`. A club with one person in it, no show and no sign-in for 60 days goes by itself, unless you allowed it the AI (`club:create` does).
- `PICTURES_MAX_MB`: room for backstage pictures of all clubs together (5,000). `0`: nobody can add any more, the ones that are there stay until they end. A gigabyte of the disk always stays free, whatever is set here.
- `ANTHROPIC_API_KEY`, `AI_MODEL`, `AI_DAILY_MESSAGES`, `AI_MONTHLY_TOKENS`: Lossify AI. Without a key the assistant only shows quick answers that need no AI.

### Pictures from Google Drive

Show admins paste links from Google Drive. This works without any setup: single files show in Lossify's gallery, a folder shows in Google's own view. With a key, folders show in Lossify's gallery as well, and people can sort them together. The key costs nothing.

| | With `GOOGLE_DRIVE_API_KEY` | Without |
|---|---|---|
| Sorting a folder with thousands of pictures, with subfolders and shortcuts | Yes, up to 10,000 pictures. New files join by themselves | No. The page says whom to ask and how to paste the links |
| Sorting an album of pasted links (500 each, several albums) | Yes | Yes |
| Order by time, copies, RAW and JPG as one, videos left out, file names for the editor | For folders | No. Shown as pasted |
| Best ones, lists, originals, taking a picture off | Yes | Yes |

The folder has to be open to "Anyone with the link"; viewer is enough. In Google Drive on a computer, Ctrl + Alt + L copies the links of the selected files, on a Mac ⌘ ⌥ L. Not tried by us.

What the person who runs the server does once:

| | Tiếng Việt | English |
|---|---|---|
| 1 | Mở <https://console.cloud.google.com> bằng tài khoản Google của câu lạc bộ, tạo một dự án mới (New project). | Open <https://console.cloud.google.com> with the club's Google account and create a new project. |
| 2 | Tìm “Google Drive API” rồi chọn “Enable”. | Search for “Google Drive API” and choose “Enable”. |
| 3 | Mở “APIs & Services”, “Credentials”, chọn “Create credentials”, “API key”. | Open “APIs & Services”, “Credentials”, choose “Create credentials”, “API key”. |
| 4 | Trong khóa vừa tạo, ở “API restrictions” chọn “Restrict key” và chỉ chọn “Google Drive API”. | In the new key, under “API restrictions”, choose “Restrict key” and only “Google Drive API”. |
| 5 | Trên máy chủ, dán khóa vào dòng `GOOGLE_DRIVE_API_KEY=` trong `backend/.env` rồi khởi động lại. Không gửi khóa vào chat và không đưa lên Git. | On the server, paste the key into the line `GOOGLE_DRIVE_API_KEY=` in `backend/.env` and restart. Never put it in a chat or in Git. |
| 6 | Mở tab Ảnh của một chương trình có thư mục ảnh. Thấy số ảnh, ảnh hiện ngay trong Lossify và nút “Cùng lọc ảnh” là được. | Open the Pictures tab of a show that has a picture folder. If you see how many pictures it has, the pictures right in Lossify and the button “Sort together”, it works. |

The project of the sign-in client works too. If the server has a fixed address, add it in the key under "Application restrictions", "IP addresses".

When a folder still shows Google's own view, the log of the server says what Google answered, once an hour at most. 400 and 401 mean that something is wrong with the key. 403 can mean that too, or that Google was asked too often: then it works again by itself.

The key reads only what anybody with the link can open. It never leaves the server, except to Google. The names of the buttons are from memory. Nobody has tried this with a real key yet: the tests use made-up answers in the format that Google describes.

### Before the first public post

A club can post a link with which people ask to join (Club, People, "Write a post"). Facebook, Messenger, Instagram, Threads and Zalo open links in a browser of their own, where Google lets nobody sign in, so the page shows the way out. How each app behaves is known only from reports. Try it with one Android phone and one iPhone and a post that only you can see:

1. Open `/login` in the phone's own browser and sign in with Google.
2. Tap the link in a Facebook post, then "Open in browser".
3. On the same page: the three dots or the share button of the app, then open in the browser.
4. The link in Messenger, and in a Zalo chat: "Open in browser".
5. Ask to join, accept on a computer, open the link in the post again: is the answer there?
6. Does the post show the club's name and the picture? It needs `WEB_DIR` and a public `APP_ORIGIN`. Facebook and Zalo keep what they saw first.

If only copying the link works, the app is still usable: that button is always there.

For a club that posts as a Facebook page, from Meta's documents and guides of 2026, not tried by us:

- Meta Business Suite can send the link by Messenger to people who comment ("Comment to message"): one message to each, within 7 days, on pages only, not in groups.
- Never make commenting the condition for getting the link (Meta's rules on spam). The link belongs in the post.
- A page without a subscription may be limited to 8 posts, reels or comments with links a month.

### Backstage pictures

People take pictures in the app for the show they are in. They need nothing to be set up. The files lie beside the database, in `<database file>.pictures`; the server makes the folder, and only its own account can read it. We expect about 60 pictures of 300 kB for a show, and they end 30 days after it, so a club should need far less than the 1 GB it can have.

- **Moving the server:** stop it, copy the folder together with the database, and start the new one only after both are there. Without the folder the pictures are lost, everything else works.
- **Backup:** `yarn db:backup` does not copy the files and says so. (With a database online they are in it: there they are rows, and the backup is the only copy.) A picture that somebody deleted has to be gone, and in a backup it would not be. If a club wants to keep pictures, an admin downloads all of a show in one file, with a folder for each day.
- **After going back to a backup:** pictures that came later are gone, and ones that were deleted since come back as empty tiles. Anybody in the show can delete those.
- **Deleting a club with `yarn club:delete`:** the running server erases the files within about twenty minutes, otherwise it does so at the next start.
- **People in the pictures:** Lossify does not know how old anybody is. Say at the first rehearsal that pictures are taken, who sees them (everybody in the show and club admins) and that everybody can delete the ones they are in. With members under 18 ask their parents first, or turn it off under Club, Settings: then only admins add pictures. This is our advice, not a lawyer's.

The camera works only over `https://` or on this machine. Nobody has tried it on a real phone yet. Before you tell people about it, take ten minutes with one Android phone and one iPhone, with Lossify opened from the home screen and from the browser: take a picture, take it back, send one in aeroplane mode, close the app, go online and open it again, sign out.

### Try the assistant without a key

```bash
npx tsx scripts/fake-ai.ts    # scripted answers in Vietnamese and English on port 4010, not a model
AI_BASE_URL=http://127.0.0.1:4010 ANTHROPIC_API_KEY=demo yarn start:dev
```

Then turn it on under Club, Settings (club admin) and in the assistant itself.

Run exactly one API process per database: the realtime hub is in memory, and so is what an undo needs.

### Isolated databases for parallel work

`test/setup-env.ts` reads `E2E_DB_FILE` (default `./test/e2e.db`). To run one spec on its own file:

```bash
E2E_DB_FILE=./test/e2e-u3.db yarn test:e2e lineup
```

`yarn test:online` takes the same variable. `E2E_TRIP_MS=70` makes each trip to the stand-in as long as a real one (default 1).

A private live server for curl checks: `DATABASE_URL=file:./dev-u2.db npx prisma migrate deploy && DATABASE_URL=file:./dev-u2.db PORT=3002 DEV_LOGIN_ENABLED=true DEV_LOGIN_CODE=lossify-dev yarn start:dev`.

## Layout

See `ARCHITECTURE.md` for the module map and request flow, and `DATABASE.md` for the schema and invariants.
