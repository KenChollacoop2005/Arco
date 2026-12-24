# Arco API

A Cloudflare Worker (`arco-api`) with a D1 database (`arco`). It handles accounts, Daily submissions, the boards, profiles, badges and syncing saved modules and residents. The site works without it; only the boards and sync need an account.

On Windows, use `npx.cmd` and `npm.cmd` in PowerShell.

## What it does

- `POST /signup`, `POST /signin`, `POST /signout`, `GET /me`, `POST /account/delete`
- `POST /account/username`: a new username, once every 24 hours; the old one is free at once
- `POST /account/password/check` then `POST /account/password`: the current password buys a 5 minute ticket, then the ticket and the new password set it and sign out every other session. Two requests, so each does one password hash and stays inside the CPU budget.
- `POST /account/showcase`: up to 3 of your badge ids to pin (an empty list goes back to the newest three)
- `POST /account/avatar`: a saved resident's looks and name as your avatar, or null for the grey peg
- `GET /sync`, `POST /sync`: saved modules (200 at most) and residents (100 at most), one row per item with its changed time; newer wins, deletions are kept for 180 days so other devices hear about them
- `POST /submit`: the puzzle id, layout, points and percent of today's Daily
- `GET /leaderboard?puzzle=arco-YYYY-MM-DD&offset=0&scope=friends`: 10 rows by percent from `offset` (ties go to the earlier result), the total, and your own row (`mine`) even when it is on the page; `scope=friends` keeps only you and your friends. Each row carries the avatar and up to 3 showcase badges with their style.
- `GET /profile?id=000-002` (dash and # optional): username, id, joined date, avatar, badges (showcase first), stats and the last 7 dailies
- `GET /boards?kind=streak|wins|average&offset=0`: all-time boards 10 rows at a time and your own row; average needs 10 or more dailies. Boards and profiles read `user_stats`, one row per player that each submit updates in the same batch, so a view reads about 2 rows per player instead of every result.
- `GET /friends`, `POST /friends/add`, `POST /friends/remove` (`{id}`): one-way friends. Adding puts the player on your list at once with no request to accept; 100 at most (`friends-full`), never yourself (`friend-self`). The list carries each friend's avatar, name, id and today's percent.
- Badges carry `style`, `stamp`, `sticker` (migration 0005) or `seal` (migration 0006); an unknown style reads as stamp.
- Sign up grants the Groundbreaker badge while the release window is open: `RELEASE_BADGE_UNTIL` in `src/config.js` is the window's last Eastern date (`YYYY-MM-DD`); empty means open. Accounts made before this update get it with the badge tool.
- `POST /account/recovery` (`{ticket}`): a new recovery code, shown once and stored hashed like a password; the old one stops working. The ticket comes from sign up or sign in (while the account has no code yet) or from `/account/password/check` (Make a new recovery code in settings).
- `POST /recover/check` (`{username, code}`) then `POST /recover` (`{username, ticket, password}`): forgot password. The code buys a 5 minute ticket; the ticket and a new password set it, burn the code, end every session and sign this device in, with a ticket for a fresh code. Two requests, one hash each. Rate limited like sign in (10 tries in 10 minutes per address).
- `POST /feedback` (`{text, kind, tab, version}`): a bug report or idea of up to 2000 characters, signed in or not, 6 an hour per address. The site also sends its own uncaught errors as kind `error` (message, short stack, version, tab and browser, at most 5 per page load); these are never linked to an account and have their own limit of 20 an hour per address. `node tools/read-feedback.js` lists the newest (`--limit`, `--type bug|idea|error`, `--local`). Deleting an account keeps its reports but drops the player id from them.
- `POST /account/tutorial`: How to play was finished or skipped; `user.tutorialSeen` stays true on every device.
- `GET /arcology`: your Arcology, made on your first visit with a starter seed from your player id and that Eastern date (stored, so it never changes). It returns the draft and the last filed plans, your residents who have not left (with any notice and the time they leave), your owned pieces, and the rules (base allowance, rent by rarity, Bricks per basic piece).
- `POST /arcology/draft` `{plan}`: saves the draft so a reload finds it. Only its shape and size are checked.
- `POST /arcology/file` `{plan, facts}`: files the plans. The server checks that owned pieces placed don't exceed the copies you own, that the Bricks used fit your capacity (base allowance plus rent from housed residents), that every housed resident is yours and has not left, that homes have room, and that a skin is one of your saved designs of the same family and size. `facts` is the browser's happiness claim per housed resident (needs and wants asked and met, hates triggered, perfectly happy, meter, happiness score); the server applies each resident's hidden departure rule to it and gives notices. From the next filing on, each resident's rent is a percent of their base rent set by this filing's score: 100% at 5, 15 points less per point below 5 (never under 50%), up to 125% above 5. Filings from before the score are worked out from their counts. A notice is permanent and the resident leaves at the next midnight Eastern.
- `POST /arcology/seen`: How the Arcology works was shown on this account.
- `POST /arcology/claim` `{plan, pid, index}` (0.4.1): records a grown "?" seedling. The draft is saved and stamped first, then the server finds the plot's light, height and type and its grown neighbours across touching plots in the stored plan, checks the recipe, that every parent was grown before the seedling started and that the seedling is grown, and rolls the chance for tier 4 and 5 crops (the third try always works, the same parents never try twice). A found crop goes into `crop_discoveries`; a missed try counts there too. Refusals: `no-seedling`, `no-plot`, `no-recipe`, `not-grown`, `tried`.
- Plants (0.4.1): `GET /arcology` also returns `crops` (found crops and open tries) and the server time `now`. A draft save and a filing refuse crops the player has not found (`unknown-crop`), wet crops outside a hydroponic planter (`wet-crop`) and a locked plot type or Field Journal piece (`plot-locked`), and stamp every plant with server time: a plant keeps its stored planting time while its plot id, slot and crop stay the same, so the browser's clock never counts.
- `GET /health`

Usernames are 2 to 20 printable ASCII characters (letters, digits and marks like `:D` or `<3`), with at least one letter or digit, no spaces, and none of `#`, `@`, `/`, `\`, the backtick or `"`. They are unique ignoring case. The blocklist reads a name with its punctuation removed and part by part.

The server never takes a resident's rarity, event or held item from the browser: it stores common and none until a server side system grants them.

Passwords are hashed with PBKDF2-SHA256 (10,000 iterations, random salt per user) after an HMAC with a server secret, `PASSWORD_PEPPER`. The iteration count is low because the free plan allows about 10 ms of CPU per request, and 10,000 iterations already take about 6 ms. Session tokens last 60 days; the database keeps only their SHA-256.

Scoring a layout takes 140 to 480 ms, far over that budget, so the Worker does not re-score.

Arcology happiness has the same problem: on the smallest Arcology (a 5 to 8 piece starter) the happiness check alone takes 32 to 61 ms in Node (`node bench/arcology.js`), against about 10 ms. So the browser computes happiness and sends it with the filing, the Worker stores it as unverified (`arcologies.verified` 0) and decides notices from it, and `tools/verify-arcology.js` re-scores stored filings later.

Residents with a notice leave on the player's next request after their midnight, not on a schedule: `GET /arcology`, `GET /owned` and `POST /arcology/file` first run one `UPDATE` that turns notices past their time into former residents. That costs nothing for players who don't come back, needs no cron trigger, and the status is never out of date when it is read. A cron trigger would cost one run a day and still leave a gap between midnight and the run. It checks the cheap things (the puzzle exists, tray counts, anchors untouched, the percent matches the points, one ranked result per player per day) and stores the result as unverified. `tools/verify-scores.js` re-scores stored layouts later.

## Deploy (first time)

1. Install the tools: `cd server`, then `npm.cmd install`.
2. Check you're logged in: `npx.cmd wrangler whoami`.
3. Pick a workers.dev subdomain, if the account doesn't have one yet: Cloudflare dashboard, Workers & Pages, and choose a subdomain when it asks (or answer wrangler's question about it during the first deploy in step 5). The Worker's address will be `https://arco-api.<subdomain>.workers.dev`.
4. Create the tables in the real database: `npx.cmd wrangler d1 migrations apply arco --remote` (answer yes).
5. Deploy: `npx.cmd wrangler deploy`. It prints the Worker's URL.
6. Set the pepper secret. Make a random value with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`, keep a copy in a password manager, then run `npx.cmd wrangler secret put PASSWORD_PEPPER` and paste it. If this secret is lost or changed, nobody can sign in again. Until it is set, sign up and sign in answer `not-set-up`.
7. Check it: open `https://arco-api.<subdomain>.workers.dev/health` in a browser. It should show `{"ok":true}`.
8. Point the site at it: in `js/config.js`, replace `SUBDOMAIN` in `API_BASE.production` with your subdomain, and commit.
9. Turn on GitHub Pages: on GitHub, the Arco repo, Settings, Pages. Under Build and deployment, Source "Deploy from a branch", branch `main`, folder `/ (root)`, Save. After the next push to main the site is at `https://kenchollacoop2005.github.io/Arco/`. The Worker only answers pages from `https://kenchollacoop2005.github.io` and localhost.
10. Push main when you're happy with it. The Worker reads daily files from `https://kenchollacoop2005.github.io/Arco/puzzles/`, so Pages has to be live before ranked submissions work.

## Deploy this update (0.4.1, run G1: farming)

Migration `0013_farming.sql` adds the `crop_discoveries` table (one row per player and crop: `found_at`, `tries`, `last_try`) and `owned_residents.likes` (a crop id, '' for none, NULL until rolled). Apply it before deploying, since a new resident now writes `likes`.

1. `cd server; npx.cmd wrangler d1 migrations apply arco --remote; cd ..`
2. `node tools/backfill-likes.js --dry` lists the likes residents owned before this update would get (from their looks seed, the same roll a new resident gets).
3. `node tools/backfill-likes.js` writes them, only where `likes` is still NULL.
4. `cd server; npx.cmd wrangler deploy; cd ..`

New route `POST /arcology/claim`; account delete also removes `crop_discoveries`. `node bench/claims.js` measured a claim at 0.3 to 1.2 ms of JavaScript with 24 planted plots.

## Deploy this update (0.4, runs F4a, F4b, F2R and F4D)

Run F4D adds no migration. It gives every Arcology a fixed Core at the plinth centre, with finite water and power. Its Worker changes:
- `cleanPlan` keeps the plan's `core` cell, two whole numbers on the plinth.
- `POST /arcology/draft` and `POST /arcology/file` refuse a plan that moves or drops a stored Core, with `400 core-moved`.

Existing Arcologies get the Core from `tools/add-core.js`. It removes the starter's basic tank and generator and redraws their lines from the Core. It writes only plans that have no Core yet, guarded in the `WHERE`. A player who opens the Arcology first gets the same change in the browser.

Deploy the Worker before the new site. An old Worker would drop the `core` field, and the site would then migrate the plan again. While the new Worker runs with the old site still live, draft saves from the old site are refused until the page is reloaded.

Read-only check of the affected Arcologies (from `server`): `npx.cmd wrangler d1 execute arco --remote --command "SELECT user_id, seed, started, length(draft) AS draft_len, length(filed) AS filed_len, filed_at FROM arcologies ORDER BY user_id"`. On Dec 4 it listed 2 rows, both with drafts only.

From PowerShell, for all four runs (remote D1 already has `0012_perks.sql`; read Dec 4, Run F4D):

1. `node tools/roll-perks.js --dry` (reads only; expect Jonas Hall and Kate Harris), then `node tools/roll-perks.js`.
2. `cd server`, then `npx.cmd wrangler deploy`, then `cd ..`.
3. `node tools/add-core.js --dry` (reads only; expect #1 and #2, each losing a tank and a generator, with no line left undrawn), then `node tools/add-core.js`.
4. Push main.

The run F4a to F2R notes follow.


Run F2R adds no migration. Its Worker changes: a won Permit Delivery goes to the Collection unopened at submit (or the first time an older reward is read), once per Daily (`INSERT OR IGNORE` on the existing `deliveries_origin` key) and only while there is room; `POST /rewards/pick` takes residents only; the reward view carries the Delivery's `id` and `opened`. Deploy the Worker and the site together, since the new site no longer offers the Delivery as a pick.

Account cleanup (Run F2R): before the site kept saved items per player, signing in copied one account's device items into the next account. `tools/clean-copied-sync.js` turns the target's copies of the source's items (same kind and id) into deletions, so the target's devices drop them on their next sync. It never writes to the source. Run it after the new site is live: `--dry` lists everything the target holds and changes nothing.

1. `node tools/clean-copied-sync.js --from=<source id> --into=<target id> --dry`
2. `node tools/clean-copied-sync.js --from=<source id> --into=<target id>`

Run F4b adds no migration. Its Worker changes: a named Exotic's unique perk is the one its name carries, and a synced visitor never keeps an Exotic name. The steps below cover both runs.

One new migration, `0012_perks.sql`. It adds four columns to `owned_residents`: `perks` (stored perks), `grace_used`, `warned` and `revealed`. It changes no existing row. Remote D1 has `0011_arcology.sql` (read Dec 3, Run F4a). Older residents get their perks from `tools/roll-perks.js`, by the same rules as a new one, written only where `perks` is empty.

Earlier steps, replaced by the list above (the migration is applied):

1. `cd server`
2. `npx.cmd wrangler d1 migrations list arco --remote` (only `0012_perks.sql` should wait), then `npx.cmd wrangler d1 migrations apply arco --remote` (answer yes).
3. `cd ..`, then `node tools/roll-perks.js --dry` (reads only; expect Jonas Hall: Musician, Kate Harris: Pipefitter), then `node tools/roll-perks.js`.
4. `cd server`, then `npx.cmd wrangler deploy`.
5. `cd ..`, then push main.

## Earlier update (0.4, run F3: Arcology; 0011 is on remote D1)

One new migration, `0011_arcology.sql`. It adds the `arcologies` table (one row per player: starter seed and date, draft, last filed plans, the claimed facts, a verified flag, help seen) and two columns on `owned_residents`, `notice_at` and `leaves_at`. It changes no existing row. Remote D1 already has `0010_owned.sql` (read Dec 3, Run F3).

The new Worker reads the new columns on `GET /owned`, so the migration goes first. From PowerShell:

1. `cd server`
2. `npx.cmd wrangler d1 migrations list arco --remote` (only `0011_arcology.sql` should wait), then `npx.cmd wrangler d1 migrations apply arco --remote` (answer yes).
3. Check it: `npx.cmd wrangler d1 execute arco --remote --command "SELECT COUNT(*) AS arcologies FROM arcologies; SELECT COUNT(*) AS residents, COUNT(notice_at) AS notices FROM owned_residents"` (0 Arcologies, no notices).
4. `npx.cmd wrangler deploy`.
5. `cd ..`, then push main.

## Checking Arcology filings

From the repo root:

- `node tools/verify-arcology.js --dry`: re-scores every unverified filing in the live database (the filed plans with the player's residents, owned pieces and saved designs) and prints, per resident, the claimed and the scored facts. A claim that avoided a notice the true facts would have given is marked.
- `node tools/verify-arcology.js`: the same, then writes `verified` (1 match, -1 mismatch). Nothing else changes; a wrong notice is for you to judge.
- `--all` re-checks filings already verified; `--local` uses the local dev database.

## Earlier update (0.4, run F1: owned items, Daily offers, Deliveries; applied, 0010 is on remote D1)

One new migration, `0010_owned.sql`. It adds `owned_residents`, `owned_pieces`, `deliveries`, `daily_rewards` and `reward_picks`, and copies every saved Daily resident (including ones saved before sources, which read as Daily) into `owned_residents` as a Common, source `daily`, temperament `threshold`, `legacy = 1`, with its saved date (or Nov 30 2026 01:41 Eastern when it had none). It deletes nothing: the old synced rows stay in `sync_items`, the Worker just stops sending them and ignores writes to them. Saved modules stay where they are and are the saved designs. Visitors (Infinite and Sandbox residents) keep syncing as before.

The Worker must not run before the migration, since every Daily submit now writes `daily_rewards`. From PowerShell:

1. `cd server`
2. `npx.cmd wrangler d1 migrations list arco --remote` (only `0010_owned.sql` should wait), then `npx.cmd wrangler d1 migrations apply arco --remote` (answer yes).
3. Check the copy: `npx.cmd wrangler d1 execute arco --remote --command "SELECT id, user_id, json_extract(data, '$.name') AS name, rarity, source, acquired, legacy FROM owned_residents"` (on Dec 3 this should list Jonas Hall and Kate Harris for player 2).
4. `npx.cmd wrangler deploy`.
5. `cd ..`, then push main.

New routes: `GET /owned` (owned residents without temperament, pieces, unopened Deliveries without contents, caps), `GET /rewards[?date=]` (the newest reward with its maths and rolls), `POST /rewards/pick` `{date, choice}` (one pick per reward, until midnight Eastern), `POST /deliveries/open` `{id}`. `POST /submit` now takes `happiness` (meter segments per resident) and returns `reward`. Rolls use a random 32 bit seed stored with the reward; `rollRewards` in `js/core/rewards.js` replays it from the stored seed, happiness and percent.

## Earlier update (beta: recovery codes, feedback, How to play, error reports)

The 0.3.3 Worker also accepts error reports (kind `error`); that needs no migration, only the deploy in step 3. Three migrations still wait from 0.2.1: `0007_recovery.sql` (recovery code columns on `users`), `0008_feedback.sql` (the `feedback` table) and `0009_tutorial.sql` (`users.tutorial_seen`). The apply command runs every waiting migration in order. From PowerShell:

1. `cd server`
2. `npx.cmd wrangler d1 migrations list arco --remote` to see what waits, then `npx.cmd wrangler d1 migrations apply arco --remote` (answer yes).
3. `npx.cmd wrangler deploy`.
4. `cd ..`, then push main.
5. Check it: `https://arco-api.kencho.workers.dev/health` shows `{"ok":true}`; sign in on the site with an old account and a recovery code should appear once; `node tools/read-feedback.js` answers "No feedback yet."

Existing accounts get their code at their next sign in. A player who stays signed in can make one from Account settings.

## Earlier update (Groundbreaker badge; deployed)

One new migration, `0006_groundbreaker.sql` (the Groundbreaker badge row, style `seal`). From PowerShell, in this order:

1. `cd server`
2. `npx.cmd wrangler d1 migrations apply arco --remote` (answer yes). It lists only `0006_groundbreaker.sql`.
3. `npx.cmd wrangler deploy`. New accounts get Groundbreaker at sign up while `RELEASE_BADGE_UNTIL` is empty or not yet past.
4. `cd ..`, then grant it to the accounts that already exist: `node tools/grant-badge.js --player 000-001 --badge groundbreaker` and `node tools/grant-badge.js --player 000-002 --badge groundbreaker`.
5. Push main. The site gets the letter by letter title, the inline sign in form, the grid paper while loading, the Friends link on your sheet, the drag and zoom badge viewer and the wax seal art.
6. Check it: `https://arco-api.kencho.workers.dev/profile?id=000-002` lists `groundbreaker` with style `seal`.

To close the window later, set `RELEASE_BADGE_UNTIL` to the last day and deploy again.

## Earlier update (friends, board paging, badge styles; deployed)

One new migration, `0005_friends.sql` (the `friends` table and `badges.style`). Apply it before deploying, because the new Worker reads both. From PowerShell, in this order:

1. `cd server`
2. `npx.cmd wrangler d1 migrations apply arco --remote` (answer yes). It lists only `0005_friends.sql`.
3. `npx.cmd wrangler deploy`.
4. Push main. The site gets the new title, resident ID cards with rarity, the profile menu, account settings, the reorganized profile sheet, the badge viewer, the boards switch with paging, friends, Share and the server down notes.
5. Check it: `https://arco-api.kencho.workers.dev/health` shows `{"ok":true}`; signed in on the site, the Friends pop-up opens with an empty list and the Boards pop-up pages with the arrows.

## Earlier update (turn in place, local dev header; deployed)

No new migrations. From PowerShell:

1. `cd server`
2. `npx.cmd wrangler deploy`. The Worker accepts a site piece turned in place (a move, 1 point) and allows the `X-Puzzle-Base` header, which only the dev Worker reads.
3. Push main. The site gets the title screen, the Sandbox tab name, the account gate on the Collection and the account stats in the results sheet.
4. Check it: `https://arco-api.kencho.workers.dev/health` shows `{"ok":true}`; a fresh load of the site shows the title screen.

## Earlier update (midnight grace, site move rule)

No new migrations. From PowerShell, in this order:

1. `cd server`
2. `npx.cmd wrangler deploy`. The Worker now ranks yesterday's Daily for an hour after Eastern midnight (stored under the puzzle's own date) and refuses a moved site piece standing on the plinth (`site-on-plinth`).
3. Push main. The site's scoring charges 1 point per moved site piece from then on, and `verify-scores.js` uses the same rule.
4. Check it: `https://arco-api.kencho.workers.dev/health` shows `{"ok":true}`, and `#boards` on the site shows the boards.

If `verify-scores.js` later marks a result as a mismatch, it rebuilds that player's `user_stats` row in the same SQL file, so profiles and boards stay right.

## Daily files

`node tools/gen-dailies.js --through YYYY-MM-DD` writes the days after today (Eastern) that have no file yet; `--force` rewrites those future days when puzzle rules change. Today's and past files are never changed. If a day has no file, the Daily tab says so and offers Infinite.

## Badges

`node tools/grant-badge.js --player 000-002 --badge creator [--note "text"]` grants a badge on the live database (a second grant only updates the note); add `--remove` to take it away, `--local` for the local dev database. New badges are added with a migration. There is no admin page or endpoint.

## Old floor rule accounts (Run M9A)

Worker secret `OLD_FLOOR_ACCOUNTS`: player ids kept on the floor rule from before Run M9 (a home judged by its lowest floor), comma separated, for example `#000-003,#000-007`. From the Dec 28 Daily (`OLD_FLOOR_UNTIL` in js/config.js) every account uses the new rule whatever the list says. Changing or deleting the secret takes effect at once, no deploy needed.

- Set or change the list: `cd server; "#000-003" | npx.cmd wrangler secret put OLD_FLOOR_ACCOUNTS; cd ..`
- Clear it (everyone moves to the new rule at once): `cd server; npx.cmd wrangler secret delete OLD_FLOOR_ACCOUNTS; cd ..`
- `node tools/verify-scores.js --old-floor=#000-003` re-scores those accounts' Dailies before Dec 28 with the old rule.

## Checking scores

From the repo root:

- `node tools/verify-scores.js --dry`: re-scores every unverified result in the live database and prints matches and mismatches, without writing.
- `node tools/verify-scores.js`: the same, then writes the verdicts (`verified` 1 for a match, -1 for a mismatch). Mismatched results drop off the board.
- `--all` re-checks results already verified; `--local` uses the local dev database instead.

## Local development

1. Make `server/.dev.vars` (git ignored) with one line: `PASSWORD_PEPPER=` and any long random value.
2. `cd server`, then `npm.cmd run dev`. It applies the migrations to a local database and serves the Worker at `http://127.0.0.1:8787`, reading daily files from the local site.
3. In another window, from the repo root: `npm.cmd run serve`, then open `http://localhost:8080`. Pages on localhost or 127.0.0.1, on any port, talk to the local Worker. VS Code Live Server works too (for example `http://127.0.0.1:5500`): the page sends its own `puzzles/` folder and the dev Worker reads the daily files from there.

## Tests

`cd server`, then `npm.cmd test`. `api.test.js` starts a local Worker on its own temporary D1 database and a small file server for the daily files; `profile.test.js` runs the Worker's handler in Node on an in-memory SQLite stand-in for D1 (`tests/d1shim.js`), so it can seed months of results; `stats.test.js` does the same for the stats table (each submit against a rebuild, the migration backfill, a verify mismatch, board order and badges, avatars); `friends.test.js` covers one-way friends, the friends board and paging of both board kinds. Nothing touches the live database.

## Measuring

`server/bench/` is a separate Worker that scores three daily par layouts and times PBKDF2. Run it with `npx.cmd wrangler dev` from that folder and open `/score?day=24` or `/pbkdf2?it=10000`. It is never deployed.

`node bench/arcology.js` (from `server/`) times the Arcology happiness check (services on the drawn lines, then the resident evaluation) on five starters, three runs each after a warm-up.

`node bench/claims.js` (from `server/`) times a crop claim (garden check, server stamping, light, height, neighbours and the chance) on five starters with 24 planted farm plots each.

`node bench/cpu.js` (from `server/`) seeds 500 players with 90 days of results and times the Worker's own JavaScript for each new endpoint, leaving out the time spent in SQLite (D1 runs queries outside the Worker).

`node bench/rows.js` (from `server/`) seeds the same data into a fresh local D1 in a temporary folder and prints rows read and written per request, through a small local Worker (`bench/rowsworker.js`), because `wrangler d1 execute` leaves rows read out of its output. Pass the path of an older `src/stats.js` to compare against it.
