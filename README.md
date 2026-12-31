# Lossify

A club planner for music groups: one place for each show's setlist (songs, the people on each part, keys and links), rehearsals with availability, and a Home that answers "what am I playing, in which key, and when is my next rehearsal" in one tap.

Vietnamese names and song titles are first-class: search works without typing the accents, and the display font has every letter.

## Layout

| Path | What it is |
| --- | --- |
| `backend/` | NestJS 11 API on Prisma 7 and a single SQLite file. Module map: `backend/ARCHITECTURE.md`; schema and invariants: `backend/DATABASE.md`. |
| `frontend/` | Vite + React + shadcn (Base UI) + RTK Query. Design system: `frontend/DESIGN.md`; structure: `frontend/ARCHITECTURE.md`. |
| `contracts/` | What both apps share: data shapes and checks, limits, links, pure rules, the reasons for a refusal, and their tests. The backend and the frontend each get a copy. |
| `deploy/` | The guide for putting Lossify online for free (`ONLINE.md`, `ONLINE.vi.md`) with its check, and examples for a server of your own: Caddy and systemd. |
| `render.yaml` | What Render sets up for the free way: one free service, nothing else. |
| `scripts/sync-contracts.sh` | Copies `contracts/` into `backend/src/contracts/` and `frontend/src/contracts/`. `--check` fails when they drift. |

No database server, no Docker, no paid service. Node 24 and yarn 1.22.

## Run it locally

```bash
# Prerequisites: Node 24 (nvm use 24), yarn 1.22

# 1) Backend (http://localhost:3000)
cd backend
yarn install                  # also runs `prisma generate` (postinstall)
cp .env.example .env          # DATABASE_URL=file:./dev.db, DEV_LOGIN_ENABLED=true, DEV_LOGIN_CODE=lossify-dev
yarn db:migrate               # prisma migrate dev (creates dev.db)
yarn db:seed                  # demo club, shows, accounts
yarn start:dev

# 2) Frontend (http://localhost:5173, proxies /api to :3000)
cd ../frontend
yarn install
yarn dev

# 3) Open http://localhost:5173 → Developer sign-in → president@lossify.local / lossify-dev
#    Other accounts: coordinator@ / member@ / newcomer@lossify.local (same code)
```

`backend/.env.example` keys that matter locally:

```
NODE_ENV=development
PORT=3000
DATABASE_URL=file:./dev.db
APP_ORIGIN=http://localhost:5173
# Extra allowed browser origins, comma-separated (dev ports are allowed automatically outside production).
CORS_ORIGINS=
# Optional: Google sign-in (create an OAuth "Web application" client; add http://localhost:5173 and http://localhost as JS origins)
GOOGLE_CLIENT_ID=
DEV_LOGIN_ENABLED=true
DEV_LOGIN_CODE=lossify-dev
SESSION_TTL_DAYS=30
# COOKIE_SECURE=false   (commented out: dev defaults to non-Secure cookies; production defaults to Secure)
```

Never copy these development values to a server: `backend/README.md` has a production checklist.

### Multiple frontends against one backend

Run one backend and as many frontends as you like, each on its own port:

```bash
cd backend && yarn start:dev                                       # shared API on :3000
cd frontend && yarn dev                                            # :5173
cd frontend && VITE_PORT=5177 yarn dev                             # :5177, a second frontend
```

Each port other than 5173 gets its own Vite cache folder (`node_modules/.vite-<port>`), so Vite's per-project command lock does not refuse the second server. Outside production the backend accepts every `http://localhost:<port>` and `http://127.0.0.1:<port>` origin. Cookies are shared per host, so use `127.0.0.1:<port>` to be signed in as a different person in another frontend. Details: `frontend/README.md`.

The backend listens on this machine only (`HOST=127.0.0.1`), because developer sign-in lets anybody in as anybody.

## Demo accounts

Sign in at `/login` → Developer sign-in with code `lossify-dev` (`DEV_LOGIN_CODE`). An address nobody has yet makes a new account without a club, which is how to try starting one.

| Email | Name | Club role | Shows | Purpose |
| --- | --- | --- | --- | --- |
| `president@lossify.local` | Chu Lê Đức Anh | admin | admin of every show | president: setlist, rehearsals, people, club settings |
| `coordinator@lossify.local` | Tam Lê | member | show admin of "Tình Ca Tình Ta" and of two past shows | show admin: plans rehearsals |
| `member@lossify.local` | Minh An | member | "Tình Ca Tình Ta", "Acoustic Night" | member: Home, song sheets, free time |
| `newcomer@lossify.local` | Bảo Ngọc | member | none | newcomer: Welcome, empty Home |
| `invitee@lossify.local` | (none yet) | invited, not joined yet | none | invited by email: is asked after signing in, and can say yes or no |
| `r01@lossify.local` … `r03@lossify.local` | Bùi Gia Khang, Phạm Nhật Mai, Quang Huy | none: ask to join | none | wait for a club admin to accept them. The third has the name of a member |

The seed also creates 20 regular members (`m01@lossify.local` … `m20@lossify.local`), a club invite link, `lossless-demo-invite` (`/join/lossless-demo-invite`), and a link for asking to join, `lossless-demo-ask` (`/join/lossless-demo-ask`). The seed is deterministic and deletes all rows before inserting, so `yarn db:seed` resets the demo at any time. What the club wrote itself (parts, sections, places, notes) is in Vietnamese; `SEED_LANGUAGE=en yarn db:seed` writes it in English. Use `yarn db:reset` only when you also want a fresh schema.

## Scripts

| Where | Command | What it does |
| --- | --- | --- |
| backend | `yarn build` | `prisma generate` + `nest build` into `dist/` |
| backend | `yarn start:dev` / `yarn start:prod` | watch mode / run `dist/main.js` |
| backend | `yarn lint` / `yarn test` | ESLint and Prettier, check only (`yarn lint:fix` corrects) / unit specs |
| backend | `yarn test:e2e` | supertest suite on an isolated SQLite file (`test/e2e.db`, or `E2E_DB_FILE`) |
| backend | `yarn db:migrate` / `yarn db:deploy` | `prisma migrate dev` / `prisma migrate deploy` |
| backend | `yarn db:seed` | reseed the demo data (deletes all rows first); in English with `SEED_LANGUAGE=en` |
| backend | `yarn db:reset` | drop, migrate and seed (never on a real database) |
| backend | `yarn club:create "<club name>" <admin email>` | starts a real club with one admin and no invite link |
| backend | `yarn club:list` / `yarn club:delete <id>` | every club on the server / delete one with everything in it |
| backend | `yarn club:demo "<club name>"` | fills a club with a demo to present, `--remove` takes it out again |
| backend | `yarn club:ai "<club name>" on\|off` | lets a club use the AI key of the server, or takes that back |
| backend | `yarn db:backup` | one file with everything, `backups/lossify-<YYYYMMDD-HHmm>.db` (safe while running); of a database online also with the pictures |
| backend | `yarn db:move --from <address> --to <address>` | copies the whole database from a file to an empty one online, or back, and compares |
| backend | `yarn db:try` | whether a database online does what Lossify needs, before anything is in it |
| frontend | `yarn dev` | Vite dev server (`VITE_PORT` / `--port` to choose the port) |
| frontend | `yarn typecheck` / `yarn lint` / `yarn test` / `yarn build` | tsc, ESLint, Vitest, production build |
| root | `scripts/sync-contracts.sh --check` | fails if the backend or frontend contract copies drift from `contracts/` |
| root | `node deploy/check-online.mjs https://<address>` | asks a page that is online whether everything is set up as it should be |
| root | `node scripts/check-advisories.mjs` | known security problems in the packages of both apps |

After editing `contracts/`, run `scripts/sync-contracts.sh` (without `--check`) to copy it into both apps.

## Going online

There are two ways:

- **For free, without a server and without a card:** pages on Vercel, the server on Render, the data at Turso. `deploy/ONLINE.md` leads through every step, [`deploy/ONLINE.vi.md`](deploy/ONLINE.vi.md) in Vietnamese. The server sleeps when nobody uses it and needs about a minute to wake up; the page says so and goes on by itself.
- **On a server of your own:** always awake, and nobody else can read the data. The rest of this part is about this way.

`backend/README.md` has the production checklist, `deploy/` has an example for Caddy and one for systemd, and `SECURITY.md` explains what protects the app and what to do when something goes wrong. In short: one small server, one Node process that serves the page and the API, one SQLite file, one proxy for HTTPS, a backup every night. The live updates are kept in memory, so run exactly one process for each database.

## More

- `PRODUCT.md`: who the app is for and what it should feel like.
- `SECURITY.md`: protections, tests, what to do in an incident.
- `backend/README.md`: settings, production checklist, isolated databases for parallel work.
- `backend/ARCHITECTURE.md`, `backend/DATABASE.md`: backend structure and data model.
- `backend/src/modules/ai/README.md`: Lossify AI, what is sent to the model provider, limits.
- `frontend/README.md`: frontend scripts and multiple frontends.
- `frontend/DESIGN.md`: the "Tờ nhạc" (song sheet) design system.
- `frontend/WORDING.md`: how the app speaks, in Vietnamese and in English, and which word it uses for what.
- `frontend/ARCHITECTURE.md`: frontend structure and data flow, and how to add a text.
