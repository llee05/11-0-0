# Optional global leaderboard

GitHub Pages continues to host the complete browser game. An optional Cloudflare Worker with a separate D1 database serves public rankings, sign-in and ranked submissions. Unconfigured or unreachable leaderboard services do not prevent ordinary play, offline play, saves, Best runs or Career records.

Rankings are global, partitioned by difficulty, catalogue release, simulation/draft/profile/trait/rating rules, opponent selection policy and ranked replay protocol version. There are no dates or daily attempts. Accounts may complete any number of ranked runs, subject to rate limits; only their best accepted result appears on each board. Both eleven-round formats use the existing Best runs ordering: match points, wins, finishing place, Sonneborn–Berger, board points, then the earlier exact tie. The public row names the format. Classic and Expert share simulation rules and rankings.

Starting a ranked run requires sign-in and a connection. The Worker issues an unpredictable 32-bit seed and opaque run ID, storing the account and current rules before any offer is revealed. The seed controls draft offers, traits/profiles and tournament randomness. The browser records legal draft decisions and each round's five-player lineup. Finishing may be offline; reconnect and submit later using the same account. If publication fails before the atomic D1 commit, the same run remains retryable; an accepted result can be checked by run ID after a lost response. The Worker replays those decisions through `dist/ranked-run.js` and the actual shared `dist/engine*.js` modules, then derives scores through `snapshotRun`. Client ratings, scores, traits, profiles and claimed seeds are never trusted. Invalid and duplicate submissions are rejected. A rejected run remains a local game; another ranked run can be started.

Replay checks legal decisions and deterministic results. It does not establish that a person played without outside help or tried no alternatives after learning the seed. Starts are limited to ten per account per hour to reduce seed shopping. Old boards remain browsable after a release changes, but this Worker validates only its bundled catalogue/rules. Before a version change the owner sets `RANKED_STARTS_PAUSED` so that new ranked runs are refused while started runs can still be submitted; the [deployment checklist](leaderboard-deployment-checklist.md) describes the drain. Retain backups and local reports if a version becomes incompatible. The [25 December audit](../reports/leaderboard-audit-2026-12-25.md) lists the manipulation and failure cases checked.

## Availability and errors

The dialog states what happened and what the player can do next, and the local game is never changed by a leaderboard failure. It distinguishes an unconfigured site, an offline browser (no request is sent), a server that does not answer within 15 seconds (30 seconds for a submission, which replays the tournament), a rate limit with the server's wait (`Retry-After`, exposed to the app and repeated as `retryAfter`), paused ranked starts, and a local ranked run whose catalogue or rules the server no longer accepts, which stays a local game without a submit button. A submission body that is not a decision list returns `400 submission` and leaves the run open; decisions that fail the replay are rejected for good. If a submission's reply is lost, the button becomes **Check submission**: the server reports the result it already accepted, or an earlier rejection, and never counts a run twice. Sign-in failures return to the application with a fixed error code in the URL fragment instead of leaving the browser on the API origin. Every error code the server returns has copy in `copy.leaderboard.errors` and a test.

## Existing Cloudflare integration

This uses the existing `backend/` Wrangler/Miniflare toolchain, `backend/db/schema.ts` and generated `drizzle/` migrations. The isolated configuration is `cloudflare/leaderboard/wrangler.json`; `cloudflare/wrangler.json` still describes the independent static Cloudflare Pages export. Neither configuration changes the existing Sites identity, its `DB` binding, or GitHub Pages deployment. The leaderboard database uses `LEADERBOARD_DB`. Its schema includes the common catalogue tables but the optional Worker loads an immutable build-time SQL catalogue snapshot, rather than importing source data during requests.

Build the snapshot with `npm run build:leaderboard` before building/deploying the Worker. It uses the same in-memory SQL importer as the static exporter. Generated snapshot files and local Wrangler state are ignored. Migrations are schema-only and run explicitly, never in request handlers.

## Authentication and configuration

The default is GitHub OAuth authorization-code flow with PKCE, using no paid identity service. GitHub's stable numeric account ID is the identity; editable display names are not account keys. No repository or email scope is requested. Provider tokens are used only for the server-side profile lookup and are not stored or sent to the browser. See [GitHub's PKCE guidance](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps).

The provider is configurable through `OAUTH_PROVIDER`, `OAUTH_LABEL`, `OAUTH_AUTHORIZE_URL`, `OAUTH_TOKEN_URL`, `OAUTH_USER_URL`, `OAUTH_SUBJECT_FIELD`, `OAUTH_NAME_FIELD` and optional `OAUTH_SCOPE`. Other providers must support authorization code + S256 PKCE, a client secret, JSON token responses and a bearer-authenticated JSON user endpoint with a stable top-level subject. OIDC discovery/ID tokens are not implemented; do not point these fields at an incompatible provider.

`AUTH_CALLBACK_URL` is the exact Worker callback registered with the provider. `AUTH_RETURN_URLS` is a comma-separated allowlist of exact static application URLs, including trailing slash and repository path. `ALLOWED_ORIGINS` contains only their origins, without paths. Production URLs must use HTTPS; HTTP is accepted only for localhost/127.0.0.1 development. Root and repository-subpath sites work with the same API. Set `LEADERBOARD_API_URL` when running `npm start`, `npm run build:pages` or `npm run build:cloudflare`; it replaces the empty `leaderboard-api` meta value in served/generated HTML and its hash-verified offline cohort. Use an API root origin, e.g. `https://11-0-0-leaderboard.ACCOUNT.workers.dev`, without `/v1` or a path. An empty value disables the optional integration. On GitHub, set the repository Actions variable `LEADERBOARD_API_URL`; the Pages build reads it. Local development can use `LEADERBOARD_API_URL=http://localhost:8787 npm start` in a separate terminal. Maintained HTML is never rewritten by these commands.

OAuth state is bound to an HttpOnly SameSite=Lax cookie on the Worker origin. The callback returns a 60-second, one-use code in the static site's fragment; a second browser-generated PKCE verifier binds that handoff to the initiating tab. The app exchanges it for an opaque seven-day bearer session kept in session storage. Third-party cookies are not needed. Only hashes of session/handoff/state tokens are stored in D1. Sign out invalidates the session. Keep the API base trusted: it receives the bearer session.

Secrets are `OAUTH_CLIENT_ID`, `OAUTH_CLIENT_SECRET` and `RATE_LIMIT_SALT` (random salt for IP-derived limiter keys). Client IDs are public identifiers but are kept out of the checked-in configuration alongside local credentials. Do not commit `.dev.vars`, tokens, a private account ID or a real D1 database ID. The committed zero UUID is an inert placeholder.

## Local checks and Worker/D1 development

Requires Node 22.13+ and the existing backend dependencies. These commands use local workerd/D1 only and do not authenticate or create a remote resource:

```bash
npm --prefix backend ci
npm run build:leaderboard
node backend/node_modules/wrangler/bin/wrangler.js d1 migrations apply LEADERBOARD_DB --local --cwd cloudflare/leaderboard
cp cloudflare/leaderboard/.dev.vars.example cloudflare/leaderboard/.dev.vars
npm run dev:leaderboard
```

Fill `.dev.vars` with a separately registered development OAuth app to test real sign-in. Without those credentials, public browsing can still be tested; the integration suite seeds an isolated test session in temporary local D1 and needs no provider/account:

```bash
npm run check
npm run test:full
npm run test:leaderboard:worker
npm run audit:ranked -- /tmp/11-0-0-ranked-replay.json
```

The optional integration suite bundles the actual production entry point, applies every generated migration, starts local workerd, issues a run, replays it and checks D1 rankings and duplicate rejection. All its database/runtime files are temporary. Browser checks belong to GitHub Actions; no local browser is required for these commands. CI runs `scripts/browser-leaderboard-qa.mjs` with synthetic OAuth and the real API/SQL adapter at desktop/390px/320px widths; it covers public browsing, sign-in, naming, both ranked formats, ordinary lineup controls, offline finishing and reload, server submission, repeated status checks, local report preservation and export/import to another origin.

## Deployment actions for the owner

These steps are documentation, not actions performed by development or CI. The [deployment checklist](leaderboard-deployment-checklist.md) adds secrets and configuration by name, migration order, the pending-run drain before a version change, rollback, monitoring and the retention decisions still owed. Run from the repository root after review. Keep the PR unmerged until ready.

1. Enable **Workers Paid**, minimum USD 5/month, in the Cloudflare account. Authentication and browsing are lightweight, but deterministic replay exceeds Workers Free's 10 ms CPU/request budget. Set a spending limit and review the configured 10,000 ms request CPU ceiling before inviting players.
2. Authenticate explicitly and create a **separate** D1 database:

   ```bash
   node backend/node_modules/wrangler/bin/wrangler.js login
   node backend/node_modules/wrangler/bin/wrangler.js d1 create 11-0-0-leaderboard --cwd cloudflare/leaderboard
   ```

   Copy `cloudflare/leaderboard/wrangler.json` to the ignored `cloudflare/leaderboard/wrangler.production.local.json`, then put the returned database UUID into its production `d1_databases` entry. Keep it out of commits. Set the production static origin and exact return URL, initially e.g. `https://OWNER.github.io/11-0-0/`. Set the callback to the expected `https://11-0-0-leaderboard.ACCOUNT.workers.dev/v1/auth/callback`. The account's workers.dev subdomain must be enabled in Cloudflare.
3. Register the OAuth app with the configured provider, using that exact Worker callback. Keep development and production applications separate. Save its client ID and secret using the commands below; enter each value at the prompt:

   ```bash
   node backend/node_modules/wrangler/bin/wrangler.js secret put OAUTH_CLIENT_ID --env production --cwd cloudflare/leaderboard --config wrangler.production.local.json
   node backend/node_modules/wrangler/bin/wrangler.js secret put OAUTH_CLIENT_SECRET --env production --cwd cloudflare/leaderboard --config wrangler.production.local.json
   openssl rand -hex 32 | node backend/node_modules/wrangler/bin/wrangler.js secret put RATE_LIMIT_SALT --env production --cwd cloudflare/leaderboard --config wrangler.production.local.json
   ```

4. Build the current shared catalogue, apply schema migrations to that database and deploy the optional API:

   ```bash
   npm run build:leaderboard
   node backend/node_modules/wrangler/bin/wrangler.js d1 migrations apply LEADERBOARD_DB --remote --env production --cwd cloudflare/leaderboard --config wrangler.production.local.json
   node backend/node_modules/wrangler/bin/wrangler.js deploy --env production --cwd cloudflare/leaderboard --config wrangler.production.local.json
   ```

5. Set the GitHub repository Actions variable `LEADERBOARD_API_URL` to the actual workers.dev origin, then rebuild/redeploy **GitHub Pages**. Keep `ALLOWED_ORIGINS` and the exact static `AUTH_RETURN_URLS` in the ignored deployment config aligned with the Pages URL. Verify public browsing, sign-in, naming, starting, offline finishing and reconnect submission. Check Workers CPU/error metrics and D1 rows read/written. No remote account setup, secrets, database creation, OAuth registration or deployment runs in CI.

## Limits, abuse controls and measurements

Verified 13 December 2026 against [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) and [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/):

| Plan/resource | Included limit |
| --- | --- |
| Workers Free | 100,000 requests/day; 10 ms CPU/request; 128 MB memory |
| Workers Paid | Minimum USD 5/month; 10 million requests/month and 30 million CPU ms/month included; default 30-second CPU/request ceiling |
| D1 Free | 5 million rows read/day, 100,000 rows written/day, 5 GB total storage |
| D1 Paid | First 25 billion reads/month, 50 million writes/month and 5 GB storage included |

Additional Paid usage is billed; check the linked current pricing before enabling it. The Worker sets a 10-second CPU/request cap. A completed submission entails one replay of all eleven rounds, not a client-score comparison. Production billing CPU comes from Cloudflare invocation metrics, not `performance.now()`. The response does not claim a CPU measurement; diagnostic `replayWallMs` is wall time and may be zero under the Workers clock.

The reproducible Linux `audit:ranked` command measures the local workerd child process’s user + system CPU from `/proc` (10 ms resolution here), and also runs the installed workerd V8 CPU profiler at 100 µs sampling, excluding idle samples. It measures the actual replay adapter and report scoring with three fixed seeds at each difficulty; transcript generation is outside the timer. Its JSON includes the rules, catalogue release, runtime versions, bundled-source SHA256, inputs and per-replay sampled active and wall time. It is a local estimate, not Cloudflare's production billing meter. Nine-run process CPU results on 13 December: **620–1,000 ms** (Normal 710–1,000; Master 670–810; Grandmaster 620–680). V8 sampled active time was 524–676 ms. Process CPU includes runtime/compiler threads and profiler/transport overhead, so it may exceed wall time; neither measurement is the production billing meter. Refresh the report when changing engine/catalogue releases.

The 25 December replay optimisation changed no outcome (see the [audit](../reports/leaderboard-audit-2026-12-25.md#replay-performance)). The same command was run on the previous and optimised engines in alternation on a machine with a load average of 50–80, which inflates absolute figures. Process CPU per replay fell from 2,200–4,060 ms (median 2,460–2,600) to 480–1,290 ms (median 720), about 71% less, with identical scores. Applied to the 13 December idle figures, that suggests roughly 180–300 ms per replay; it remains far above Workers Free's 10 ms.

The 25 December polish pass removed repeated planner work, a second fixture computation per round, deep tournament copies and the repeated candidate scan in Normal field selection, again without changing any outcome (`tests/replay-probe.test.mjs`; evidence in the [polish pass plan](polish-pass-plan.md#worker-5--leaderboard-reliability-and-performance)). Three `audit:ranked` runs on each engine in alternation, at a load average of about 14, gave a median process CPU per replay of 690 ms before and 350 ms after (V8 sampled active time 485 and 192 ms), with identical scores. Normal, which registers a sampled historical field, fell from 1,060 to 580 ms; Swiss Normal field selection alone fell from about 225 to 58 ms. Replay still needs Workers Paid.

`tests/ranked-replay-equivalence.test.mjs` compares replays, round recommendations and forecasts with `tests/fixtures/ranked-replay-reference.json`, recorded from the unoptimised engine by `node scripts/ranked-replay-reference.mjs --write`. Rewrite that reference only after the ruleset guard has recorded a new replay identity, never to accept a changed output under the same identity; until then the comparison is skipped with a message.

D1 enforces the limiter across isolates: 120 requests/IP/minute, 12 authentication requests/IP/minute, 10 starts/account/hour, 20 submissions/account/hour and 5 display-name changes/account/hour. IP values are salted SHA256 keys; raw IPs are not stored. Requests are capped at 32 KB and 128 recorded decisions, and public pages at 50 rows with bounded pagination. CORS uses exact allowlists; mutations require an allowed Origin and bearer session. The hourly submission limiter bounds replay work. This is basic abuse resistance, not a distributed denial-of-service shield. Rate-limit writes and index updates count toward D1 quotas. The daily cleanup removes expired credentials and buckets; account identities, issued/rejected runs, decision traces and accepted best results persist until the owner removes them. Avoid collecting email addresses or provider tokens. Plan retention and account-deletion policy before a public launch.

## Future custom domains and origin transfers

The site can stay on GitHub Pages at a repository subpath or move to its supported custom root domain. The API can remain on workers.dev or later use a Worker custom domain. Update the browser API base, `ALLOWED_ORIGINS`, exact `AUTH_RETURN_URLS`, `AUTH_CALLBACK_URL` and the provider's registered callback together. Worker custom domains require an active Cloudflare DNS zone for that domain; follow [Cloudflare's custom-domain guide](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/). Do not point the static site at the Worker or modify the existing Sites binding.

Before changing the **website origin**, open **Saves & offline → Download game & records** on the old origin. That version-two JSON contains the complete active save, retained Best runs and every Career record, including records no longer present in Best runs. Import it on the new origin, inspect the preview and choose to replace the game or merge records only. Existing browser data is backed up before writes; reports and Career remain importable when the active game's rules/catalogue are incompatible. Version-one backups still import but contain no Career ledger. Theme and login sessions are not game records and are not included; sign in again after moving. Keep the old URL available until regular players have exported their records. Browser storage and prepared offline caches cannot be shared across origins.
