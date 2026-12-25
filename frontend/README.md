# Lossify frontend

React and TypeScript app for the Lossify club planner. How to run everything: `README.md` in the root folder. Design: `DESIGN.md`. Structure and data flow: `ARCHITECTURE.md`.

## Scripts

| Command | What it does |
| --- | --- |
| `yarn dev` | Vite dev server on `http://localhost:5173`, `/api` proxied to `http://127.0.0.1:3000` |
| `yarn typecheck` | TypeScript check (`tsconfig.app.json`) |
| `yarn lint` | ESLint (`src/contracts` is ignored: it is a synced copy) |
| `yarn test` | Vitest: rules, hooks and components |
| `yarn build` | Type check, then production build |

Environment (optional): `VITE_PORT` sets the dev server port; `API_TARGET` changes the backend the proxy talks to. For a page online: `VITE_HOSTED`, `VITE_DATA_REGION` and `VITE_SERVER_REGION` (`deploy/ONLINE.md`); a build at Vercel sets the first by itself.

## Multiple frontends (one backend)

Several dev servers can run at once against one backend, for example one per browser profile:

```bash
# terminal 1: the shared backend (http://localhost:3000)
cd backend && yarn start:dev

# terminal 2: the default frontend
cd frontend && yarn dev                       # http://localhost:5173

# terminal 3: a second frontend on its own port
cd frontend && VITE_PORT=5177 yarn dev                    # http://localhost:5177
```

How it works:

- Each port other than 5173 gets its own Vite `cacheDir` (`node_modules/.vite-<port>`). Vite takes a "command lock" under `cacheDir` and refuses a second `vite` for the same project when they share one; separate cache folders remove the clash, so `--bypass-lock` is not needed.
- The port comes from `VITE_PORT`, or else from `--port <n>` / `--port=<n>`, or else 5173.
- The backend allows every `http://localhost:<port>` and `http://127.0.0.1:<port>` origin outside production. For another host, add the origin to `CORS_ORIGINS` in `backend/.env`.
- Cookies are per host, not per port: all `localhost` ports share one sign-in. To sign in as a different user in a second tab set, open that frontend at `http://127.0.0.1:<port>` instead (separate cookie jar).
- Every frontend proxies `/api` to the same backend (`API_TARGET`, default `http://127.0.0.1:3000`).

Node 24 and yarn 1.22. Contract copies in `src/contracts/` come from the repository's `contracts/` folder via `scripts/sync-contracts.sh`; never edit them here.
