# Arco API

A Cloudflare Worker (`arco-api`) with a D1 database (`arco`). It handles accounts, Daily submissions and the daily board. The site works without it; only the board needs an account.

On Windows, use `npx.cmd` and `npm.cmd` in PowerShell.

## What it does

- `POST /signup`, `POST /signin`, `POST /signout`, `GET /me`, `POST /account/delete`
- `POST /submit`: the puzzle id, layout, points and percent of a Daily result
- `GET /leaderboard?puzzle=arco-YYYY-MM-DD`: the top 10 by percent (ties go to the earlier result) and your own rank
- `GET /health`

Passwords are hashed with PBKDF2-SHA256 (10,000 iterations, random salt per user) after an HMAC with a server secret, `PASSWORD_PEPPER`. The iteration count is low because the free plan allows about 10 ms of CPU per request, and 10,000 iterations already take about 6 ms. Session tokens last 60 days; the database keeps only their SHA-256.

Scoring a layout takes 140 to 480 ms, far over that budget, so the Worker does not re-score. It checks the cheap things (the puzzle exists, tray counts, anchors untouched, the percent matches the points, one ranked result per player per day) and stores the result as unverified. `tools/verify-scores.js` re-scores stored layouts later.

While `DAILY_TEST_MODE` is `"1"` in `wrangler.toml`, nothing is ranked.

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

## Going live with ranked Dailies

1. Set `DAILY_TEST_MODE = false` in `js/config.js` and `DAILY_TEST_MODE = "0"` in `wrangler.toml` (the top `[vars]`).
2. Make sure today's and the coming days' files are in `puzzles/` and pushed.
3. `npx.cmd wrangler deploy`, then push the site.

## Checking scores

From the repo root:

- `node tools/verify-scores.js --dry`: re-scores every unverified result in the live database and prints matches and mismatches, without writing.
- `node tools/verify-scores.js`: the same, then writes the verdicts (`verified` 1 for a match, -1 for a mismatch). Mismatched results drop off the board.
- `--all` re-checks results already verified; `--local` uses the local dev database instead.

## Local development

1. Make `server/.dev.vars` (git ignored) with one line: `PASSWORD_PEPPER=` and any long random value.
2. `cd server`, then `npm.cmd run dev`. It applies the migrations to a local database and serves the Worker at `http://127.0.0.1:8787`, reading daily files from the local site.
3. In another window, from the repo root: `npm.cmd run serve`, then open `http://localhost:8080`. Pages on localhost talk to the local Worker.

## Tests

`cd server`, then `npm.cmd test`. The tests start two local Workers with their own temporary D1 databases (one ranked, one in test mode) and a small file server for the daily files. Nothing touches the live database.

## Measuring

`server/bench/` is a separate Worker that scores three daily par layouts and times PBKDF2. Run it with `npx.cmd wrangler dev` from that folder and open `/score?day=24` or `/pbkdf2?it=10000`. It is never deployed.
