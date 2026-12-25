# Lossify online for free

Tiếng Việt: [ONLINE.vi.md](ONLINE.vi.md)

This guide is for somebody who has never put a website online. Read a step to its end before you begin it. Plan two hours, and do it when no show is near.

It was written from the public documentation of the four companies in December 2026. **Nobody has gone through it with real accounts yet.** Buttons may have other names or stand elsewhere. Where the documentation does not say how a page looks, this guide says so: then look for the thing, not for the exact word. If a page offers something that this guide does not mention, leave it as it is.

## What you get

| Part | Company | What it does | Plan |
| --- | --- | --- | --- |
| Pages | Vercel | sends Lossify to phones and computers, and passes everything on to the server | Hobby, $0 |
| Server | Render | does the work | Hobby workspace, instance type Free, $0 |
| Data | Turso | keeps songs, people, rehearsals and backstage pictures | Free, $0 |
| Sign-in | Google | lets people sign in with Google | $0 |

What free means here:

- The server sleeps after 15 minutes without visitors. The next visitor waits about a minute. Lossify says so and goes on by itself.
- Render allows 5 GB a month. Lossify counts everything its server sends. From 3.5 GB on it shows only small backstage pictures. From 4.2 GB on it shows none and takes no new ones until the next month. Everything else goes on.
- If a limit is reached all the same, the company stops the service until the next month. It costs nothing, as long as there is no card.

## Four rules

1. **Never enter a card, anywhere.** None of the steps needs one. If a page asks for a card, a payment method or a billing account, close it. You are in the wrong place, or the company has changed its rules. Without a card nobody can charge you.
2. **Never press “Upgrade”, “Pro”, “Start trial”, “Add payment method” or “Enable overages”.** Not even where it says “free for 14 days”.
3. **Send the two secrets to nobody.** They are the database token and `ORIGIN_SECRET`. No friend, no company support, no AI assistant and no chat needs them. They only go from one page into a field of another page. Never put them into a file of this repository: it is public.
4. **Leave Lossify AI off.** Its key, `ANTHROPIC_API_KEY`, belongs to a service that charges for every question. Never enter one at Render. With one, the server does not start.

## What you need

- A computer with this repository, Node 24 and yarn 1.22, and once `cd backend && yarn install`. The commands below are for Linux and macOS. On Windows use Git Bash or WSL.
- A Google account, and the GitHub account that the repository belongs to.
- A password manager for the values below. Make one note “Lossify online” and fill it in as you go:

| Name | Looks like | You get it in | It goes to | Secret |
| --- | --- | --- | --- | --- |
| Test address | `https://<project>-git-next-<name>.vercel.app` | step 1 | Google, Render | no |
| Live address | `https://<project>.vercel.app` | step 1 | Google, Render | no |
| `DATABASE_URL` | `libsql://<database>-<name>.turso.io` | step 2 | Render | no |
| `DATABASE_TOKEN` | a very long line | step 2 | Render | **yes** |
| `GOOGLE_CLIENT_ID` | ends with `.apps.googleusercontent.com` | step 3 | Render | no |
| `ORIGIN_SECRET` | 64 letters and digits | step 4 | Render, Vercel | **yes** |
| Server address | `https://<service>.onrender.com` | step 4 | `frontend/vercel.json` | no |

You try everything on the branch `next` first, at the test address. The live page does not change until step 7. If nobody uses the live address yet, there is a shorter way:

## Straight to the live address

Without a test address, most of step 7 falls away too. The new version has to be on the branch `main` first: `render.yaml` stands in the list of files there. Until step 5 is done, the live page only says that Lossify is starting. Go through the steps in their order, with these changes:

| Step | Instead |
| --- | --- |
| 1 | Leave out point 3 |
| 3 | “Authorized JavaScript origins”: only the live address |
| 4 | The branch is `main`, and `APP_ORIGIN` is the live address |
| 5 | Both values only for **Production**. Change `frontend/vercel.json` on the branch `main`. Leave out point 4 |
| 6 | `git switch main`, and the live address in place of the test address |
| 7 | Only point 8 |

## Step 1. Vercel: look up the two addresses

The project at Vercel exists already and is connected to GitHub.

1. Open vercel.com, sign in, and open the project.
2. **Check that it is free.** Open the settings of your account or team and there “Billing”. It must say **Hobby**, and there must be no card. If it says Pro or Pro Trial, stop and change it back to Hobby first.
3. In the project, open the list of deployments. Open the newest one of the branch `next`. Among its addresses is one with `-git-next-` in it. That is the test address. It stays the same for every new version of the branch. The others, with random letters, change each time: do not use them.
4. The live address is the one the project shows for “Production”.
5. Write both down, beginning with `https://` and **without** a slash at the end.

Do not press: “Upgrade to Pro”, “Password Protection” (it costs money), “Buy domain”.

## Step 2. Turso: the database

1. Open app.turso.tech/signup and sign up. Turso says: no credit card required. If a card is asked for, stop here.
2. **Check that it is free.** Look for “Billing” or “Plan”. It must say **Free**. If there is a switch for overages, it must be **off**: with overages on, Turso charges for everything above the free limits. There must be no payment method.
3. Make the database. The documentation describes this only for the command line, not for the web page. If the web page has a button for a new database, use it. Otherwise install Turso's command line as their documentation describes it (docs.turso.tech, part “CLI”), sign in with it, and run `turso db create lossify`.
   - Name: `lossify`
   - Location: **Tokyo** (`aws-ap-northeast-1`), the nearest to the server. Second choice: Mumbai (`aws-ap-south-1`). Write down which one it is: step 5 needs it.
4. Copy its address into your note as `DATABASE_URL`. It begins with `libsql://`.
5. Make a token for this database: on its page, or with `turso db tokens create lossify`. It must be allowed to read **and write**. Choose no end date, or Lossify stops on that day. Put it into the password manager as `DATABASE_TOKEN`, at once: it may be shown only this once.
6. Try the database from your computer, before anything is in it. `read -rs` waits until you paste the token and press Enter. It shows nothing and does not end up in the history of the terminal:

   ```bash
   cd backend
   export DATABASE_URL='libsql://…'        # your address between the quotes
   read -rs DATABASE_TOKEN && export DATABASE_TOKEN
   yarn db:try
   ```

   Every line has to begin with `OK`, and the last one is “This database does what Lossify needs.” If one says `WRONG`, stop here and keep the output (it holds no token). Do not use the database.

   Leave this terminal open: step 6 needs it. When you close it, both values are forgotten.

## Step 3. Google: the sign-in

1. Open console.cloud.google.com and sign in. Make a new project named `Lossify`, or take the one you have for it. If Google offers a free trial or credits, do **not** start it: it asks for a card. You don't need it.
2. **Check that it is free.** Open “Billing” in the menu. It should say that this project has no billing account. Leave it so.
3. Look for “Google Auth Platform” (search field at the top). Fill in “Branding”:
   - App name: `Lossify`. Support email: yours.
   - Homepage: the live address. Privacy policy: the live address with `/privacy` at its end.
   - Leave the logo empty: with one, Google wants to check the app first.
4. Under “Audience”, choose External if it asks. Press **Publish app**, so that it says “In production”. Otherwise it is only for people on a list.
5. Under “Clients”, make a new client. Type: **Web application**. Name: `Lossify online`.
   - “Authorized JavaScript origins”: add the test address, and as a second one the live address. Each with `https://`, without a slash at the end.
   - “Authorized redirect URIs”: leave empty.
6. Create it. Copy the **client ID** into your note as `GOOGLE_CLIENT_ID`. Lossify does not use the “client secret”: don't copy it anywhere.

The key for Google Drive is not needed. Without it, folders with pictures appear in Google's own view. You can add one later (`backend/README.md`, “Pictures from Google Drive”).

## Step 4. Render: the server

Make the second secret first. Run `openssl rand -hex 32` in a terminal and put the line into the password manager as `ORIGIN_SECRET`.

1. Open render.com and sign up, best with the GitHub account of the repository. No page of Render says that a card is needed for this. If one is asked for, stop.
2. If it asks for a workspace plan, choose **Hobby**, $0. Not Pro, Scale or Enterprise.
3. **Check that it is free.** Open “Billing”. It must say Hobby, and there must be no payment method. Only with one could Render charge you: for more than 5 GB, or for more minutes of building.
4. Choose **New**, then **Blueprint**. A blueprint is a list of what Render should set up. It stands in the file `render.yaml` of this repository.

   If Render wants a card only for a blueprint, enter none. Go back and choose **New**, then **Web Service**, with the same repository and the branch `next`. Copy everything from `render.yaml` by hand: region, root directory (`backend`), both commands, the health check path, and each name under `envVars` with its value. The instance type has to be **Free**. Then go on with point 8.
5. Connect the repository. Give Render access to this one repository only, not to all.
6. Choose the branch **`next`**. Give the blueprint a name, for example `lossify`.
7. Render shows what it is going to make. **Look closely before you go on.** It must be exactly **one** web service, and beside it **Free**. If you see “Starter”, “Standard”, a price, a database or a disk, go back and create nothing. The blueprint says `plan: free`, so then something is wrong.
8. Render asks for these values:

   | Field | What to enter |
   | --- | --- |
   | `DATABASE_URL` | from your note |
   | `DATABASE_TOKEN` | from the password manager |
   | `ORIGIN_SECRET` | from the password manager |
   | `APP_ORIGIN` | the **test address**, with `https://`, without a slash at the end |
   | `GOOGLE_CLIENT_ID` | from your note |
   | `FIRST_CLUB_NAME` | the name of your club |
   | `FIRST_ADMIN_EMAIL` | the Google address you will sign in with |
   | `PRIVACY_CONTACT` | whom people can ask about their data: an email or a name. It is public, on `/privacy` |
   | `GOOGLE_DRIVE_API_KEY` | leave empty |

   Render asks for them only now. Later you change them in the service under “Environment”.
9. Create it. The first build takes some minutes. The log of the service shows what happens. It is ready when the service says “Live”.
10. Copy its address into your note as the server address: `https://<service>.onrender.com`. If the name was taken, Render has added something to it. Copy, do not type.
11. In the settings of the **blueprint**, turn **Auto Sync** off (“No”). Otherwise every change of `render.yaml` on GitHub is carried out at once, also one that makes a paid service.
12. In the settings of the **service**, check: Instance type **Free**. Auto-Deploy **off**: each build uses up minutes, and you decide when there is a new version.

Open the server address with `/api/health` at its end. After a minute at most you see `{"status":"ok","db":"ok"}`. Any other page at this address stays empty, with the error 403. That is right.

Do not press: “Upgrade” beside the instance type, “Add disk”, “Scale”, “New PostgreSQL”, “New Key Value”, “Add payment method”.

## Step 5. Vercel: connect the pages with the server

First the values, then the change on GitHub: a value only counts for versions that are built after it.

1. In the project, open “Settings”, then “Environment Variables”. Add:

   | Key | Value | Environment |
   | --- | --- | --- |
   | `ORIGIN_SECRET` | from the password manager, exactly the one at Render | **Preview**, only for the branch `next` |
   | `VITE_DATA_REGION` | where the database is: `aws-ap-northeast-1` for Tokyo, `aws-ap-south-1` for Mumbai | Preview and Production |

   `VITE_DATA_REGION` is not secret. `/privacy` tells people with it in which country their data is. If the server is not in Singapore, also add `VITE_SERVER_REGION` with Render's name of the region (`oregon`, `ohio`, `virginia` or `frankfurt`).

   On the same page, turn on **Automatically expose System Environment Variables**. Without it, a link in a chat has no picture.

   Why only `next`: a preview of any other branch could otherwise reach the data of your club too.
2. Tell the page where the server is. First see that the address is really that of your server:

   ```bash
   node deploy/check-online.mjs --server https://<service>.onrender.com
   ```

   If it says `WRONG`, do not go on. Then, on github.com, open the repository, choose the branch **`next`**, and open `frontend/vercel.json`. Press the pencil. Find the one line with `not-set.invalid`:

   ```
   "dest": "https://not-set.invalid/api/$1",
   ```

   Replace only `not-set.invalid` with your server address without `https://`:

   ```
   "dest": "https://<service>.onrender.com/api/$1",
   ```

   Commit it to the branch `next`. This address is no secret. Take care that every letter is right: whoever owns the address in this line gets everything that people send to Lossify.
3. Vercel builds the branch by itself. Wait until the new deployment is “Ready”.
4. On the free plan, Vercel can ask visitors of a test address to sign in at Vercel. If the check in step 6 says so, open “Settings”, then “Deployment Protection”, and turn **Vercel Authentication** off until you have finished trying. Leave “Password Protection” alone: it costs money.

## Step 6. Try it

On your computer, with the newest state of the branch:

```bash
git switch next && git pull
node deploy/check-online.mjs https://<test address>
```

It asks the page from outside like a visitor, changes nothing and needs no key. If something says `WRONG`:

| No. | What to do |
| --- | --- |
| 1 | Is it the address with `-git-next-`? If Vercel asks for a sign-in: step 5, point 4 |
| 2, 3, 4 | The address shows another version. Is the newest deployment of `next` “Ready”? |
| 5 | Open the service at Render and its log. Is the last deploy “Live”? A line there with “Invalid environment” or “is wrong” names the value: correct it under “Environment” |
| 6 | `ORIGIN_SECRET` is not the same in both places, or Vercel has not built since. Copy it again into both, then “Redeploy” at Vercel |
| 7 | `GOOGLE_CLIENT_ID` at Render |
| 8 | `APP_ORIGIN` at Render must be exactly the address you are checking |
| 9, 10, 11 | Do not go on. Keep the output and ask somebody who knows the code |
| 12 | Is it the right server address? If it says that the server answers everybody, `ORIGIN_SECRET` is missing at Render |

After a change under “Environment”, Render starts the server again, or offers to: choose to deploy.

Then by hand:

1. Open the test address on your phone. Sign in with the Google address from `FIRST_ADMIN_EMAIL`. Lossify asks whether you want to join your club: join. If Google says `origin_mismatch`, the address is missing under “Authorized JavaScript origins”. A new one can take a while there.
2. Make a show and add a song.
3. Open Lossify on a second device as well, with the same show on both. Add a song on one. On the other it appears after a second or two. If it takes up to half a minute each time, Vercel holds the live updates back. Lossify then asks every 30 seconds. That works too, but write it down.
4. Take a picture under “Hậu trường” (Backstage) and look at it on the second device.
5. Leave Lossify closed everywhere for 20 minutes. Open it: it should say that it is starting, and open by itself after about a minute. If it takes much longer or shows something else, write down what.
6. Open `/privacy`. Under “Other companies” it names Vercel, Render and Turso with the right places.
7. Make the first backup, in the terminal of step 2: `yarn db:backup`. The file is in `backend/backups/`. It holds everything, also the pictures, so keep it as safe as the data itself.
8. Then run `unset DATABASE_URL DATABASE_TOKEN`, or close this terminal. As long as both are set, every command in it works with the real data of your club.

## Step 7. The live page

From here on, everybody who opens the live address sees the new Lossify instead of the old one. The data is the same as at the test address: what you tried there is there. Delete it in the app first if you don't want it.

1. Make a **new** `ORIGIN_SECRET` with `openssl rand -hex 32`, and put it into the password manager in place of the old one. Vercel keeps every version it has ever built, each under an address of its own and with the old secret. With a new one they no longer reach the server.
2. Vercel, “Environment Variables”: delete the `ORIGIN_SECRET` for Preview. Add the new one, only for **Production**.
3. Render, “Environment”: set `ORIGIN_SECRET` to the new one and `APP_ORIGIN` to the **live address**, both at once. From now on the test address no longer reaches the server. That is right: a server believes one page.
4. GitHub: open a pull request from `next` into `main` and merge it. Vercel builds the live page by itself.
5. Render: in the settings of the service, change the branch to `main` if that field is there, and in the settings of the blueprint too. Then choose “Manual Deploy” once.
6. `node deploy/check-online.mjs https://<live address>`, and point 1 to 3 of “by hand” once more.
7. If you turned **Vercel Authentication** off in step 5, turn it on again.
8. In Lossify, make an invite link under Club and send it to your members.

## A new version later

1. Push or merge into `main`. Vercel builds the pages by itself, within a few minutes.
2. Go to Render right away and choose “Manual Deploy”. The server does not do it by itself.
3. Run `check-online.mjs`.

Before an update that changes the database, make a backup.

## Every month

- `yarn db:backup`, and after each show. Set the two values first as in step 2. Afterwards `unset DATABASE_URL DATABASE_TOKEN`.
- Look at “Billing” at Vercel, Render, Turso and Google: no card, still the free plan, overages off. No `ANTHROPIC_API_KEY` at Render.
- Look at the usage at Render (outbound bandwidth, 5 GB) and Turso.

Companies change their free plans. If one of them wants money from some day on, your backup runs on any other server: see “Back to a server of your own”.

## When something is red

| What you see | What it is | What to do |
| --- | --- | --- |
| “Lossify hasn't started yet” (it says so after three minutes) | The server does not start | Render: open the log of the service. A line with “Invalid environment” or “is wrong” names the value |
| The same, and Render says “Suspended” | The hours or gigabytes of this month are used up | Wait for the 1st. **Do not enter a card.** The data is safe at Turso |
| “… the free plan of the database is used up” | A limit at Turso | Reading works. Look at the usage at Turso. It ends with the month. Leave overages off |
| “… as many pictures as it can this month” | Lossify protects the limit of Render by itself | Nothing. It ends on the day it names |
| The page of Vercel says that it is paused | A limit at Vercel. It can last up to 30 days and may not end by itself | Look at “Usage” at Vercel. Do not upgrade |
| “This request didn't come from Lossify” when you save or sign in | `APP_ORIGIN` is not the address people use | Render, “Environment” |
| Google: `origin_mismatch` | The address is missing at Google | Step 3, point 5 |
| A build at Vercel is red | The pages stay as they were | Open the deployment and read the last lines of its log |
| A deploy at Render is red | The server before it goes on running | The same. If the new version had changed the database already, the old server starts anew by itself after about a minute. If the page still says after five minutes that it is starting: “Manual Deploy”, then “Restart service” |
| “This account isn't in a club yet”, and you are the first admin | `FIRST_ADMIN_EMAIL` is not the address you signed in with | Correct it at Render and deploy. This works until somebody has joined the club |
| An email about a payment or an invoice | It may be false: many of them are | Do not open its links. Type the address of the company yourself and look at “Billing” |

If a secret has got into wrong hands:

- `ORIGIN_SECRET`: make a new one, enter it at Render and Vercel, and build both again. In between, Lossify does not work for some minutes.
- `DATABASE_TOKEN`: make a new token at Turso and enter it at Render. The documentation we read does not say how to end the old one. Look for it on the page of the database. If there is no way, make a backup, copy it into a new database with `yarn db:move`, and delete the old database.

## Undo everything

At any point, and nothing of it costs money:

1. **The live page as it was before:** on GitHub, open the merged pull request and press “Revert”. Vercel builds the old state. If Vercel offers a rollback in the list of deployments, that is quicker.
2. **Keep the data:** `yarn db:backup` first.
3. **Render:** delete the blueprint first, then the service. The other way round, the blueprint can make the service again.
4. **Turso:** delete the database. Then nobody can bring the data back except from your backup.
5. **Vercel:** remove `ORIGIN_SECRET` and `VITE_DATA_REGION`. The project itself may stay.
6. **Google:** delete the client `Lossify online`.
7. **GitHub:** under your settings, “Applications”, take away Render's access.
8. If you don't need the accounts, delete them too.

## Back to a server of your own

The backup is an ordinary database of Lossify. `backend/README.md` describes such a server.

1. At Render, suspend the service, so that nobody saves anything meanwhile.
2. On the new server: `yarn db:move --from libsql://… --to file:./prod.db`, with `DATABASE_TOKEN` set as in step 2. It copies the pictures too, compares everything and deletes nothing.
3. Follow the production checklist in `backend/README.md`. Add the new address at Google.
4. Only when everything is there: “Undo everything” from point 3.
