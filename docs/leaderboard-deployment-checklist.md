# Leaderboard deployment checklist

This checklist is for the owner deploying the optional ranked leaderboard. Development and CI never run these steps: they create no Cloudflare resources, register no OAuth application and handle no secrets. The commands use the repository's own Wrangler (`npm --prefix backend ci` installs it) and the ignored production configuration described in the [leaderboard guide](leaderboard.md#deployment-actions-for-the-owner). Values shown as `OWNER`, `ACCOUNT` or `<…>` are placeholders. Never commit a real database ID, account ID, client ID, client secret, salt, token or `.dev.vars` file.

Status on 25 December 2026: the Worker, migrations, client, error copy and tests are complete, and nothing is deployed. Activating the leaderboard needs only the owner steps below: a Workers Paid account, a separate D1 database, a production OAuth application, three secrets, the ignored production configuration, the `LEADERBOARD_API_URL` Actions variable, then sections 4 and 9. The decisions at the end are owed before a public launch.

Shorthand used below:

```bash
WRANGLER="node backend/node_modules/wrangler/bin/wrangler.js"
PROD="--env production --cwd cloudflare/leaderboard --config wrangler.production.local.json"
```

## 1. Prerequisites

- [ ] A Cloudflare account with **Workers Paid** (minimum USD 5/month) and a spending limit. Ranked replay takes hundreds of milliseconds of CPU, well above Workers Free's 10 ms per request; see [limits and measurements](leaderboard.md#limits-abuse-controls-and-measurements). Check current prices before enabling it.
- [ ] The account's workers.dev subdomain is enabled, or a Worker custom domain is ready.
- [ ] Permission to register an OAuth application with the provider (GitHub by default) for the production callback. Development and production applications are separate.
- [ ] Node.js 22.13 or newer; `npm --prefix backend ci` has run.
- [ ] The commit being deployed has passed CI, including `npm run test:full` and `npm run test:leaderboard:worker`.
- [ ] `node scripts/ruleset-guard.mjs` prints "Ruleset guard matches the fixture." on that commit. Note its replay identity (catalogue release, rules version, opponent policy, ranked version): it names the boards this deployment opens.
- [ ] `cloudflare/leaderboard/wrangler.production.local.json` exists locally (copied from `wrangler.json`), is ignored by Git, and holds the real production database UUID, origins and callback.

## 2. Secrets (names only)

Store each with `$WRANGLER secret put <NAME> $PROD` and enter the value at the prompt. Never pass a secret on the command line, in a file under the repository or in CI.

| Name | Purpose | Rotation |
| --- | --- | --- |
| `OAUTH_CLIENT_ID` | Production OAuth application identifier. Public in the sign-in URL, but kept out of committed configuration. | When the OAuth application is replaced. |
| `OAUTH_CLIENT_SECRET` | Exchanges authorization codes. | Rotate at the provider, then `secret put`; existing sessions continue. |
| `RATE_LIMIT_SALT` | Salts IP-derived limiter keys so raw IPs are never stored. Generate with `openssl rand -hex 32`. | Rotating resets IP limiter buckets only. |

## 3. Configuration values

Set in the ignored production configuration (`env.production.vars`) unless noted.

| Name | Value | Notes |
| --- | --- | --- |
| `ALLOWED_ORIGINS` | `https://OWNER.github.io` | Origins only, comma-separated, no paths. HTTPS in production. |
| `AUTH_RETURN_URLS` | `https://OWNER.github.io/11-0-0/` | Exact application URLs with trailing slash and repository path. Sign-in failures also return here. |
| `AUTH_CALLBACK_URL` | `https://11-0-0-leaderboard.ACCOUNT.workers.dev/v1/auth/callback` | Must exactly match the provider's registered callback. |
| `OAUTH_PROVIDER`, `OAUTH_LABEL` | `github`, `GitHub` | Provider key stored with accounts, and the button label. Do not change the key after launch: accounts are keyed by provider and subject. |
| `OAUTH_AUTHORIZE_URL`, `OAUTH_TOKEN_URL`, `OAUTH_USER_URL` | GitHub's endpoints (already in `wrangler.json`) | Other providers need authorization code with S256 PKCE and a JSON user endpoint. |
| `OAUTH_SUBJECT_FIELD`, `OAUTH_NAME_FIELD`, `OAUTH_SCOPE` | `id`, `login`, empty | The subject must be stable. No email or repository scope. |
| `RANKED_STARTS_PAUSED` | unset | Set to `1` only to drain runs before a version change (section 6). |
| `d1_databases[].database_id` | The UUID printed by `d1 create` | Production configuration only. The committed zero UUID is a placeholder. |
| `limits.cpu_ms` | `10000` (committed) | Per-request CPU ceiling. |
| `triggers.crons` | `17 3 * * *` (committed) | Daily removal of expired sessions, OAuth states, handoff codes and limiter buckets. |
| GitHub Actions variable `LEADERBOARD_API_URL` | `https://11-0-0-leaderboard.ACCOUNT.workers.dev` | API origin without `/v1` or a path. A repository variable, not a secret. Empty disables the leaderboard in the static build. |

## 4. First deployment

Run in this order from the repository root.

1. [ ] Authenticate: `$WRANGLER login`.
2. [ ] Create the separate database: `$WRANGLER d1 create 11-0-0-leaderboard --cwd cloudflare/leaderboard`. Put the UUID into the ignored production configuration only.
3. [ ] Register the production OAuth application with the exact `AUTH_CALLBACK_URL`.
4. [ ] Store the three secrets (section 2).
5. [ ] Build the catalogue snapshot: `npm run build:leaderboard`.
6. [ ] Apply migrations (section 5): `$WRANGLER d1 migrations apply LEADERBOARD_DB --remote $PROD`.
7. [ ] Deploy the Worker: `$WRANGLER deploy $PROD`.
8. [ ] Check `https://…workers.dev/v1/config`: its `catalogueRelease`, `rulesVersion`, `opponentPolicy` and `version` equal the guard identity noted in section 1, and `startsPaused` is absent.
9. [ ] Set the `LEADERBOARD_API_URL` Actions variable, then rerun the Pages workflow on `main`.
10. [ ] Smoke test (section 9).

## 5. Migration order

- [ ] Migrations in `drizzle/` are schema-only and run in journal order. Never edit a migration that any database has applied; add a new generated one with `npm run db:generate` and commit the SQL, snapshot and journal together.
- [ ] List pending migrations before applying: `$WRANGLER d1 migrations list LEADERBOARD_DB --remote $PROD`.
- [ ] Apply migrations **before** deploying Worker code that uses them. Additive migrations are safe with the previous Worker version still serving.
- [ ] Request handlers never create or alter tables. If a deployment fails after a migration, the previous Worker keeps working on the additive schema.

## 6. Releasing a rules or catalogue change (pending-run drain)

A new catalogue release, rules version, opponent policy or ranked replay version opens new boards. Runs issued under the old identity but not yet submitted can no longer be accepted: the server answers `409 version_changed` and leaves them issued. Ranked saves never carry forward to new rules (their ticket names the old identity), so the updated game keeps such a run as a backup and records a finished one as a local report. Ordinary unfinished games carry forward only when `SAVE_UPGRADES` lists the old identity and the new rules replay them exactly. Drain ranked runs first.

1. [ ] Confirm the change is versioned: the guard fixture records the new identity and keeps the old one under `retired` (see the [release pass plan](release-pass-plan.md#ruleset-versioning-rule)).
2. [ ] Announce the change and the drain window (suggested: 7 days; runs may be finished offline and submitted later).
3. [ ] Pause new ranked runs on the **current** Worker: set `RANKED_STARTS_PAUSED` to `1` in the production configuration and `$WRANGLER deploy $PROD`. Check that `/v1/config` shows `"startsPaused":true`. Players see that new ranked runs are paused; submissions continue.
4. [ ] Watch the pending runs drain:

   ```bash
   $WRANGLER d1 execute LEADERBOARD_DB --remote $PROD --command \
     "SELECT catalogue_release, rules_version, opponent_policy, replay_version, count(*) AS issued, max(issued_at) AS newest FROM leaderboard_runs WHERE status='issued' GROUP BY 1,2,3,4"
   ```

   Abandoned runs never drain, so end the window by date or when recent runs (`issued_at` within the window) reach zero.
5. [ ] Deploy the new version: `npm run build:leaderboard`, apply any new migrations, remove `RANKED_STARTS_PAUSED` from the configuration and `$WRANGLER deploy $PROD`. Then rerun the Pages workflow immediately so the site and API identities match. Until the site updates, players on the old site see that the server uses another version and are asked to reload.
6. [ ] Verify: `/v1/config` shows the new identity without `startsPaused`; `/v1/boards/versions` still lists the old boards; an old board still loads in the dialog's version menu.

## 7. Rollback

- [ ] Worker code only: `$WRANGLER deployments list $PROD`, then `$WRANGLER rollback <version-id> $PROD`. Accepted results are unaffected.
- [ ] Rolling back across a version change reopens the old boards. Runs issued under the newer identity then receive `409 version_changed` and stay local games. Pause starts first (section 6, step 3) if both versions might be live for a while.
- [ ] Static site: rerun the last good Pages workflow run, or revert the merge on `main`.
- [ ] Data: D1 Time Travel restores the database to a point in time. Inspect first with `$WRANGLER d1 time-travel info LEADERBOARD_DB $PROD`, then restore with `$WRANGLER d1 time-travel restore LEADERBOARD_DB --timestamp=<RFC3339 time> $PROD`. A restore discards every later write, including accepted results, so use it only for data damage.
- [ ] Never edit an applied migration to roll back schema. Add a new migration instead.

## 8. Monitoring

- [ ] Workers metrics for the leaderboard Worker: requests, errors, and CPU time per invocation. Submissions carry the replay cost; investigate any "exceeded CPU" errors against the 10,000 ms limit.
- [ ] Workers Logs (observability is enabled): each accepted replay logs `{"event":"ranked_replay","runId",…,"replayWallMs"}`. Wall time may read zero in Workers and is not a CPU measurement.
- [ ] Rate of `429` responses: a rise means the limiters are working or set too tight.
- [ ] D1 metrics: rows read and written per day and storage. Every API request writes one limiter row, so writes track traffic.
- [ ] Billing: Workers Paid usage against the spending limit.
- [ ] Weekly, run status counts with `$WRANGLER d1 execute … --command "SELECT status, count(*) FROM leaderboard_runs GROUP BY status"`. A rising share of `rejected` runs points to a client and server version mismatch or a replay bug.

## 9. Smoke test after each deployment

- [ ] The site loads and plays with the leaderboard visible; ordinary play needs no account.
- [ ] Rankings load without signing in, on a phone-width window as well.
- [ ] Sign-in completes and returns to the game; cancelling at the provider returns to the game with "Sign-in was cancelled".
- [ ] A ranked run can be started, finished (also offline after starting) and submitted; the result appears once.
- [ ] Submitting the same run again reports the accepted result rather than a second entry.

## Decisions still owed

Make these before inviting the public, and publish the outcome in a privacy note:

- [ ] **Retention.** Accounts (provider subject and display name), issued, rejected and accepted runs with their decision traces, and best results currently persist indefinitely. The daily cleanup removes only expired credentials and limiter buckets. Decide how long to keep unsubmitted and rejected runs, and whether accepted traces are kept for re-verification.
- [ ] **Account deletion.** Decide how a person asks for deletion and what is removed: the account, its sessions, its runs and its board rows. Board positions of other players shift when rows are removed.
- [ ] **Display names.** Decide on moderation for offensive or impersonating names. Names are not unique.
- [ ] **Abuse response.** Decide whether and how to remove results from boards. The leaderboard verifies legal decisions on a server-issued seed; it cannot show that someone played without help or tried no alternatives.
