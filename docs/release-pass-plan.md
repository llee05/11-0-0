# Release pass plan · 24 December 2026

This is the contract for the four concurrent release-pass workers and the integration job. It is based on `b8e6c0b` (PR #27). The coordinator branch `fm/el-01-coordinator` adds only the shared guard and balance comparison described under [Shared foundation](#shared-foundation). Simulation outcomes, saves, catalogue data and leaderboard data are unchanged on this branch.

Workers commit locally on their own branches from the coordinator head. They do not push or open pull requests. The integration job merges all four, runs the [verification plan](#integration-verification-plan) and opens the single pull request.

## What the inspection found

The engine, catalogue, saves, ranked replay and audits are mature. This pass tunes and presents them. It does not replace any of them.

- **Drafting follows rating.** The [16 December draft audit](../reports/draft-strategy-2026-12-16.md) found that Quick Draft's own estimate took a strictly lower game rating on 26 of 1,280 picks (2.0%), never by more than 20 points, and gained −0.018 match points over a pure rating draft (95% interval −0.064 to +0.028). The baseline rerun below reproduces these numbers on `b8e6c0b`.
- **Why.** Board conditions are drawn uniformly for each board (`matchContext` in `dist/traits.js`), so a specialist meets its condition on about one board in four, or one in eight for rook endings. Most conditional bonuses are +56 to +80 with small penalties elsewhere, which averages to roughly +10 to +16 Elo, less than a typical rating gap within an offer. `draftValue` scores each player alone against a fixed reference mix. Squad composition, the board each player will occupy and the reserve's role never enter the draft estimate. The captain can already place specialists on boards whose conditions are visible, and the [captaincy audit](../reports/captaincy-2026-12-12.md) found 0.59 to 1.16 match points per event from reserve rotation.
- **Difficulty is calibrated.** The [12 December report](../reports/difficulty-balance-2026-12-12.md) set target bands for perfect runs by the top-decile cohort: Normal 5–10%, Master 1–3%, Grandmaster below 0.5%, in both formats. Only opponent selection was tuned to meet them.
- **Replay cost.** A ranked replay takes 620–1,000 ms of local process CPU ([leaderboard guide](leaderboard.md#limits-abuse-controls-and-measurements)), which forces Workers Paid. A CPU profile of the six guard transcripts on this machine puts most self time in `search`, `neutralBoard` and `planLineup` in `dist/engine-planning.js`, `expectedMatchPoints` in `dist/engine-match.js`, and `structuredClone` of whole tournaments in `dist/engine-tournament.js`.
- **Versioning exists.** Saves and ranked tickets carry `RULES_VERSION` (`career-traits-6/squad-profiles-4/olympiad-8/competitive-draft-1/era-balanced-1`), the catalogue release and `OPPONENT_POLICY` (`historical-fields-2`). The Worker validates only its bundled identity; old boards stay browsable by identity. Until now nothing failed when outcomes changed without a version change; the guard below closes that gap.
- **Leaderboard on phones.** At 390px the rankings table clips the BP and Format columns and breaks display names mid-word, and Previous/Next appear as full-width buttons even with a single page of results (see the before screenshots).
- **Save compatibility gaps.** `dist/app-storage.js` writes every incompatible save to the single key `11-0-0:save:v4:backup`, so a second incompatible load overwrites an earlier backup. Its incompatibility notice and two Best-run storage notices are hard-coded strings rather than `dist/content.js` copy. Worker 4 owns both.

## Shared foundation

These exist on the coordinator branch before parallel work starts.

| Path | Purpose |
| --- | --- |
| `scripts/ruleset-guard.mjs` | Captures one seeded Quick Sim and one ranked transcript for each difficulty and format, digests their reports and ties them to the replay identity: catalogue release, `RULES_VERSION`, `OPPONENT_POLICY` and `RANKED_VERSION`. Also records `SAVE_VERSION` and `HISTORY_VERSION`. `--write` refuses changed outcomes under an unchanged identity and moves a replaced identity, with its transcripts, to `retired`. |
| `tests/fixtures/ruleset-guard.json` | The recorded guard. Generated only by the script. |
| `tests/ruleset-guard.test.mjs` | Fails on outcome or storage-format drift, replays all six transcripts, submits two through the real `leaderboardFetch` adapter, and checks that retired identities are browsable but rejected with `409 version_changed` and never rescored. |
| `scripts/compare-balance.mjs` | Reads `audit-difficulties.mjs` and `audit-drafts.mjs` reports and compares them with the recorded baseline and acceptance ranges. Runs no simulation. |
| `reports/release-pass-baseline-2026-12-24.json` | Baseline metrics extracted from the full audits on `b8e6c0b`, plus the acceptance ranges. |
| `tests/compare-balance.test.mjs` | Checks the comparator's PASS/WARN/FAIL rules and that the baseline reproduces its own difficulty rows. |

No other interface is required up front. Each worker's new modules are owned by that worker alone, as listed in the [ownership table](#file-ownership-and-dependencies).

## Ruleset versioning rule

Any change that can alter a seeded draft, a tournament outcome or a replayed ranked score needs a new identity. Presentation, copy, performance and validation-message changes need none, and must leave `tests/fixtures/ruleset-guard.json` byte-for-byte unchanged.

| Change | Bump | Owner |
| --- | --- | --- |
| Trait effects, definitions, `TRAIT_BONUS_CAP`, career trait assignments or random trait rolls | `TRAIT_RULESET` in `dist/traits.js`, next `career-traits-7` | Worker 1 (Worker 4 rides the same bump for sourced career-assignment corrections) |
| Styles, presets, stamina, fatigue, form, consistency, `profileOutlook` | `PROFILE_RULESET` in `dist/player-profile.js`, next `squad-profiles-5` | Worker 1 |
| Board probabilities, condition generation, colours, pairings, scoring, AI or recommended reserve planning, round simulation | `SIMULATION_RULESET` in `dist/engine-rules.js`, next `olympiad-9` | Worker 1 |
| Offer weights, `draftValue`, `rankedCandidates`, `completeDraft` | `DRAFT_RULESET` in `dist/engine-rules.js`, next `competitive-draft-2` | Worker 1 |
| Era rating mapping | `RATING_RULESET`; not planned in this pass | none |
| Opponent field selection | `OPPONENT_POLICY`, next `historical-fields-3`; keep the previous policy valid for registered saves | not planned; Worker 1 must ask first |
| Catalogue facts: ratings, federations, identities, snapshots, Legends | Catalogue release changes automatically. Bump the `CATALOGUE_FORMAT` policy marker only when selection rules change | Worker 4 |
| Ranked action set or wire format | `RANKED_VERSION` in `dist/ranked-protocol.js`, next `2` | Worker 2 |
| Saved game shape | `SAVE_VERSION` plus validation and a deliberate migration or backup path | Worker 1 for new draft/tournament fields; Worker 4 for storage handling |
| Best-run report shape | `HISTORY_VERSION`; prefer deriving new data from existing reports instead | Worker 3 must ask first |

Rules for every bump:

1. Bump each constant at most once in the integrated pull request. If two workers need the same constant, both use the same next value. The integrator keeps one.
2. In the same commit, run `node scripts/ruleset-guard.mjs --write`, update `tests/refactor-fixtures.json` (see [regeneration](#regenerating-shared-fixtures)), and correct version strings in `README.md`, `AGENTS.md` and `data/traits.md`.
3. Saves: a changed `RULES_VERSION` or catalogue release makes `validSave` reject older active games. The existing load path copies them to a backup before a fresh draft. Completed games were recorded as Best runs and Career entries when they finished, and those reports stay readable under their own recorded rules. An incompatible save is only backed up, not recorded, so Worker 4 checks that a completed save missing from Best runs is recorded before backup and makes the backup non-destructive.
4. Leaderboard: boards are keyed by difficulty, catalogue release, rules, opponent policy and replay version, so a bump opens new boards. Accepted entries on old boards are never rescored or deleted and remain browsable through `/v1/boards/versions`. A run issued under the old identity but not yet submitted receives `409 version_changed`; it remains a local game and report. The deployment checklist (Worker 2) drains pending runs before a rules change is deployed.
5. Never retire an identity that was not released. When merging branches that each rewrote the guard, restore the coordinator version of `tests/fixtures/ruleset-guard.json` and run `--write` once on the merged tree.

## Deterministic balance method

### Seed collection

All seeds are fixed formulae. The worker count never changes results. Every audit freezes and hashes its module graph before drafting.

| Use | Cohort | Draft seed | Tournament seed |
| --- | --- | --- | --- |
| Difficulty | 10,000 Quick Draft squads; the top decile by mean `draftValue` (1,000 squads) plus the first 200 ordinary drafts; offset 0 | `(0x44524146 + index * 997) >>> 0` | `(0x544f5552 + trial * 1009) >>> 0` |
| Fresh cohort for WARN rows | Same, `--offset 1000` | same formula | same formula |
| Draft strategy | 256 trials, offset 0, three policies (rating, profile, coverage) plus any policy Worker 1 adds | `(0x1bfda550 + (i + 1) * 997) >>> 0`, separate stream per pick | `(0x544f5552 + i * 1009) >>> 0` |
| Ruleset guard | One Quick Sim and one ranked run per field | Quick Sim `(0x11000001 + i * 7919) >>> 0` | ranked `(0x52414e4b + i * 104729) >>> 0` |
| Worker 4 QA | Guard seeds plus difficulty draft indices 0–63, every field | as above | as above |

### Commands

```bash
node scripts/audit-difficulties.mjs --pool 10000 --runs 1000 --overall 200 --workers 8 --output /tmp/difficulty.json
node scripts/audit-drafts.mjs --runs 256 --workers 8 --output /tmp/drafts.json
node scripts/compare-balance.mjs --baseline reports/release-pass-baseline-2026-12-24.json \
  --difficulty /tmp/difficulty.json --drafts /tmp/drafts.json --output /tmp/comparison.json
```

The difficulty audit runs 7,200 tournaments and the draft audit 4,608. On the coordinator machine (12 cores) they took 21 minutes (10 workers) and 6 minutes (8 workers, the script's maximum). `--formats`, `--difficulties`, smaller `--pool`/`--runs` and `--offset` give fast development loops; acceptance always uses the full sizes above.

### Baseline on `b8e6c0b`

Both audits were rerun at full size on 24 December. They reproduce the published reports exactly: the difficulty audit's exceptional assignment hash is `9244bf72…c4487ae`, and the draft audit's results and picks hashes are `efc2ced6…5e236a7` and `4ebf1f19…c1f43b46`. Catalogue `6ca89d23…bfdffad40`, rules `career-traits-6/squad-profiles-4/olympiad-8/competitive-draft-1/era-balanced-1`, opponent policy `historical-fields-2`, Node 26.7.0. Extracted metrics are in `reports/release-pass-baseline-2026-12-24.json`.

Difficulty. Exceptional means the top decile of 10,000 Quick Draft squads; ordinary means the first 200 drafts.

| Format | Difficulty | Exceptional 11–0–0 | Wilson 95% | Exceptional mean wins | Ordinary mean wins |
| --- | --- | ---: | ---: | ---: | ---: |
| Modern Swiss | Normal | 55 / 1000 (5.5%) | 4.25–7.09% | 8.52 | 7.71 |
| Modern Swiss | Master | 20 / 1000 (2.0%) | 1.30–3.07% | 7.76 | 6.91 |
| Modern Swiss | Grandmaster | 3 / 1000 (0.3%) | 0.10–0.88% | 6.85 | 6.00 |
| Early round robin | Normal | 72 / 1000 (7.2%) | 5.76–8.97% | 8.58 | 7.61 |
| Early round robin | Master | 16 / 1000 (1.6%) | 0.99–2.58% | 7.37 | 6.10 |
| Early round robin | Grandmaster | 1 / 1000 (0.1%) | 0.02–0.56% | 5.78 | 4.50 |

How strongly drafting tracks rating (256 paired seeds, 1,280 picks per policy, six fields):

| Measure | Profile | Coverage |
| --- | ---: | ---: |
| Picks strictly below the highest eligible game rating | 26 (2.0%) | 24 (1.9%) |
| Squads different from the rating draft | 33 of 256 | 38 of 256 |
| Paired MP over rating, six-field mean [95%] | −0.018 [−0.064, +0.028] | −0.018 [−0.071, +0.035] |
| Best field | Swiss Grandmaster +0.066 | Round robin Normal +0.055 |
| Worst field | Round robin Grandmaster −0.098 [−0.175, −0.020] | Round robin Grandmaster −0.078 |

Rating-draft match points per tournament: Swiss 17.83 / 16.67 / 15.29 and round robin 17.98 / 15.87 / 13.05 (Normal / Master / Grandmaster). In short, picking the highest game rating is never measurably worse than the mechanics-aware estimate, and the estimate rarely disagrees with it.

### Acceptance ranges

`scripts/compare-balance.mjs` holds these ranges, and the baseline file records them.

| Check | PASS | WARN | FAIL |
| --- | --- | --- | --- |
| Exceptional perfect-run rate, each of six fields | Observed rate inside Normal 5–10%, Master 1–3%, Grandmaster 0–0.5% | Outside the band but its Wilson 95% interval overlaps it | Interval misses the band |
| Ordinary Quick Draft mean wins, each field (n = 200) | Within ±0.35 of baseline | Within ±0.5 | Beyond ±0.5 |
| Profile picks strictly below the highest eligible rating | 6–35% of picks | none | Outside 6–35% (baseline 2.0% fails by design) |
| Best mechanics-aware policy over rating, six-field paired MP | At least +0.05 with the 95% interval above zero | none | Below either bound (baseline fails by design) |
| Worst single field for that policy | At least −0.15 MP | none | Below −0.15 |
| Rating still matters | Best policy gains at most +0.6 MP | Gains more than +0.6 | none |

A WARN difficulty row needs one rerun with `--offset 1000`. Pool both cohorts (2,000 squads); the pooled rate must lie inside the band. The draft-depth rows are Worker 1's targets. If no rule change meets them without breaking a difficulty row, Worker 1 submits the best measured candidate with its comparison and says so, and the integration report names the failing rows. Do not meet them by adding variance: that penalises favourites without creating decisions.

## Shared data formats

### Player editions (catalogue)

Owned by Worker 4. Shape is unchanged in this pass; adding a field requires a schema migration and is not planned.

| Field | Meaning |
| --- | --- |
| `id` | `${snapshotId}:${personId}`, stable edition ID used by saves and ranked picks |
| `personId` | Canonical person, `fide:<id>`, `chessmetrics:<id>` or `historical:<name>`; crosswalks in `data/identity-links.json` |
| `nation`, `year`, `rank` | Source country-year snapshot, list year and source rank |
| `rawRating` | Published source rating, immutable |
| `eraAdjustment`, `rating` | Capped ±150 rank mapping and the resulting game base |
| `title`, `source` | Source title and per-edition citation |

Changing any of these changes the catalogue release, which retires saves and opens new leaderboard boards (see the [versioning rule](#ruleset-versioning-rule)). Worker 4 batches all factual corrections into one release change.

### Traits and career profiles

`dist/trait-data.js` has two regions with different owners.

- `TRAITS` (lines 1–28): `[id, name, description]`. Worker 1 owns the mechanics and must keep each description exactly aligned with `effect()` in `dist/traits.js`. Trait IDs are stable: never rename or remove one, because saves and reports store them.
- `CAREER_PROFILES`: `[personId, name, traitId, sourceUrl, note]`. Worker 4 owns the facts: person ID, citation, source note and whether a cited recurring career characteristic supports the assigned trait. Changing a `traitId` is a mechanical change. Worker 4 may change one only with a reliable source and only under Worker 1's `career-traits-7` bump, and lists each change in its report so the integrator can confirm the bump.
- `dist/player-profile.js` presets map trait IDs to fictional style, stamina and consistency. Worker 1 owns them. They are game values, not sourced personal qualities.
- `data/traits.md`: Worker 1 owns the numerical rules sections; Worker 4 owns source records and coverage notes.

### Biographies and records

`dist/player-bios-data.js` (`schemaVersion: 1`, canonical person ID → locale → sourced fields), `dist/player-records.js`, `data/notable-games-sources.md` and `dist/portraits/` belong to Worker 4. Every text field keeps its `sources`. Unsupported claims are removed or qualified, never replaced with unsourced text.

### Result card

Owned by Worker 3, in a new pure module `dist/result-card.js`. It derives everything from an existing completed report (`snapshotRun` output, `HISTORY_VERSION` 1) so no saved field changes and archived Best runs can produce cards too.

```js
resultCard(run) → {
  version: 1,
  teamName, mode, difficulty, format, fieldSize,         // fieldSize = run.standings.length
  rank, summary: {w, d, l, mp, bp, sb}, perfect, champion, titleMargin,   // titleDetails(run.standings)
  squad: [{id, name, flag, nation, year, rating, rawRating, trait, traitName, score, games}],
  notable: [{kind: 'decisive' | 'upset' | 'top-scorer' | 'clincher', round, board, playerId, opponent, result}],
  identity: {rulesVersion, catalogueRelease, seed},
}
```

`notable` reuses `decidingBoard`, `tournamentStory` and the existing upset threshold in `dist/tournament-story.js`; Worker 3 may add pure helpers there. Cards render locally (SVG to PNG download, Web Share where supported, copy text fallback). Nothing is uploaded. All names are escaped. A ranked badge, if shown, reads the active game's `ranked` ticket and never claims acceptance the client has not received from the server.

### Player-facing copy

New runtime text goes in `dist/content.js`, grouped by screen. Each worker adds keys only in its namespaces: Worker 1 `draft`, `strategy`, `planning`; Worker 2 `leaderboard`; Worker 3 `tournament`, `reveal`, `replay`, `runComparison` and a new `resultCard`; Worker 4 `biography`, `playerRecords`, `catalogue`, `storage`. Approved wording may change only where a mechanic change makes it false; say so in the commit message. Follow [WRITING_STYLE.md](../WRITING_STYLE.md).

## Worker 1 · Drafting and strategic depth

Size: **large**.

Goal: a lower-rated specialist is sometimes the right pick, and the player can see why.

Deliverables:

1. Diagnosis report `reports/draft-depth-2026-12-NN.md`: reproduce the baseline, then measure which mechanisms decide picks: condition frequency, bonus size, board order, reserve use and fatigue. Use the paired seeds above.
2. Rule changes to existing systems only: traits, conditions, board placement, fatigue, reserve value and composition. Candidate directions, each to be measured, not assumed: condition distributions that depend on both lineups' styles so composition is predictable; a composition-aware `draftValue` (squad coverage, expected board, reserve role); fatigue and rest values that make the fifth player matter; specialist bonuses large enough relative to typical in-offer gaps. No new trait IDs, captain attributes, staff or leadership bonuses.
3. Version bumps per the [rule](#ruleset-versioning-rule), with the guard rewritten once.
4. Presentation in drafting and team management: show, for each candidate, the squad conditions and counters it adds, the board it would likely take and the expected trade-off against the highest-rated candidate. Classic may show estimates from the shared resolver; Expert must not show rating-derived ranks or estimates. Match preparation explains specialist placement against the visible conditions. Keep `squad-strategy.js` read-only with respect to saved state.
5. An added audit policy in `scripts/audit-drafts.mjs` if needed to express the intended strategy, with the paired comparison against rating.

Acceptance:

- All six difficulty rows PASS (or WARN resolved with the fresh cohort); ordinary mean wins PASS.
- Draft-depth rows PASS, or the documented fallback above.
- At least three unit-tested, concrete offers (fixed traits, profiles and squads) where the estimate and the forecasts prefer a strictly lower-rated candidate, with the reason visible in the comparison markup.
- Forecasts still equal simulation for identical inputs; planners never see future results or daily swings.
- `npm run check`, `npm test` and the guard pass after `--write`.

Tests to add or adjust: `tests/traits.test.mjs`, `tests/player-profile.test.mjs`, `tests/squad-strategy.test.mjs`, `tests/audit-drafts.test.mjs`, `tests/captaincy.test.mjs`, `tests/engine.test.mjs` (additive), `tests/refactor-fixtures.json` (regenerated) and the guard fixture.

## Worker 2 · Leaderboard and competitive integrity

Size: **medium**.

Deliverables:

1. Audit report `reports/leaderboard-audit-2026-12-NN.md` covering invalid submissions, manipulation (seed shopping, replaying alternatives, forged lineups, oversize or malformed bodies, cross-account submission, concurrent duplicates), duplicate handling and ruleset compatibility, with each finding fixed or justified.
2. Replay performance without changing any outcome: profile first, then optimise the hot paths named above (planner search, neutral boards, match-point distributions, tournament cloning, cache reuse within one replay). `tests/fixtures/ruleset-guard.json` must stay byte-for-byte unchanged. Refresh the measurements in `docs/leaderboard.md` with `npm run audit:ranked`, before and after.
3. Clear availability and error feedback in `dist/app-leaderboard.js` and `dist/leaderboard-client.js`: unconfigured, offline, rate limited (with `Retry-After`), retired local ranked run, rejected, duplicate and accepted-after-lost-response states. Copy in `copy.leaderboard`. Fix the phone layout of the rankings table and hide or disable paging controls that have nowhere to go; put the rules in a scoped leaderboard block of `styles.css`.
4. A deployment and configuration checklist (`docs/leaderboard-deployment-checklist.md`): prerequisites, secrets by name only, configuration values, migration order, the pending-run drain before a rules change, rollback, monitoring and the data-retention decision still owed. No provisioning, no real IDs or secrets.
5. Schema changes only if a finding needs one: a new generated migration, never an edit to an applied one.

Acceptance:

- Guard unchanged; `tests/leaderboard*.test.mjs`, `tests/ranked-saves.test.mjs` and `npm run test:leaderboard:worker` pass.
- Replay CPU reduced and measured with the same `audit:ranked` method; no weakened check (every decision is still replayed on the server and client scores are never inputs).
- Every error code the server can return has player-facing copy and a test.

Tests: new cases in `tests/leaderboard.test.mjs` and `tests/leaderboard-client.test.mjs` for each finding, `scripts/test-leaderboard-worker.mjs` for runtime paths, and a replay-equivalence test that compares optimised and reference outputs over the guard transcripts.

## Worker 3 · Presentation and player engagement

Size: **medium**.

Deliverables:

1. Tournament summary: decisive boards, the specialist or reserve decisions that mattered, and short post-tournament feedback derived from the recorded reports (for example points lost to fatigue or a reserve that won a decisive board). Derived only from report data.
2. Shareable result cards per the [format](#result-card), from both the live results view and archived Best runs.
3. Mobile readability, accessibility and navigation: focus order, landmarks, labelled controls, contrast in both themes, 320px and 390px widths, reduced motion. Keep the scorebook look and avoid new chrome.

Acceptance:

- No change to the guard, saves or report format.
- Cards render identically for the same report, escape names and work offline (new assets added to `scripts/browser-assets.mjs` and the static-release assertions).
- Desktop, 390px and 320px screenshots of the results view and card; keyboard-only path through results and sharing.

Tests: `tests/result-card.test.mjs` (pure data and markup), additions to `tests/tournament-story.test.mjs` and `tests/match-reveal.test.mjs`, static asset tests in `tests/pages.test.mjs`, `tests/cloudflare.test.mjs` and `tests/offline.test.mjs`, and regenerated `tests/refactor-fixtures.json` markup entries.

## Worker 4 · Historical data and quality assurance

Size: **large**.

Deliverables:

1. Data audit report `reports/data-audit-2026-12-NN.md`: ratings against pinned sources, era adjustments against `dist/rating-rules.js`, federations and affiliations, duplicate people and namesakes, biography and trait claims against their citations, and era representation (draft pool and opponent fields by decade).
2. Factual corrections only with reliable sources, batched into one catalogue release. Unsupported claims are removed or qualified. Missing data stays missing.
3. Automated integrity checks in a new `tests/data-integrity.test.mjs`: source URL and checksum presence, unique edition and person IDs, identity-link consistency, complete top fives, the 2700 cutoff, era-adjustment arithmetic and cap, every career profile's person present in the catalogue with a source URL, every biography field sourced, no duplicate person across Legends and national editions without a link.
4. Save and simulation validation across the QA seeds: version-4 saves captured from the coordinator base (draft, mid-tournament, completed, ranked mid-run) plus Best runs, Career and portable backups. After the integrated rules change they must be backed up or recorded, never lost. Fix the single-key backup overwrite in `dist/app-storage.js` and move its notice into `copy.storage`.
5. Difficulty validation: run the full audits on the integrated tree for the integration job, or provide the commands and expected ranges.

Acceptance:

- Every factual change cites a reliable source in the report; no fabricated data.
- New integrity tests pass on the coordinator base before any data change, then on the corrected data.
- Saves captured under the coordinator identity survive the integrated rules change as backups, Best runs or Career entries.

Tests: `tests/data-integrity.test.mjs`, `tests/save-compatibility.test.mjs` with compressed fixtures in `tests/fixtures/`, plus additions to `tests/catalog.test.mjs`, `tests/historical.test.mjs`, `tests/player-biography.test.mjs` and `tests/browser-saves.test.mjs`.

## File ownership and dependencies

Only the listed owner may restructure a file. Others make small, additive edits and describe them in the commit message so the integrator can reapply them.

| Files | Owner | Others |
| --- | --- | --- |
| `dist/traits.js`, `dist/player-profile.js`, `dist/engine-draft.js`, `dist/engine-rules.js`, `dist/squad-strategy.js`, `dist/app-draft.js`, `dist/app-planning.js`, `dist/app-guides.js`, `dist/trait-data.js` `TRAITS`, `scripts/audit-drafts.mjs`, `scripts/audit-captaincy.mjs`, `scripts/audit-simulation.mjs` | Worker 1 | none |
| `dist/engine-fixtures.js`, `dist/engine-save.js` | Worker 1 | Worker 4 additive validation only |
| `dist/engine-planning.js`, `dist/engine-match.js`, `dist/engine-tournament.js`, `dist/engine-catalogue.js` caches | Worker 2 for output-preserving performance | Worker 1 minimal rule edits only |
| `server/leaderboard*.mjs`, `backend/leaderboard/`, `cloudflare/leaderboard/`, `backend/db/schema.ts`, `drizzle/` (new migrations only), `dist/ranked-run.js`, `dist/ranked-protocol.js`, `dist/leaderboard-client.js`, `dist/app-leaderboard.js`, `docs/leaderboard*.md`, `scripts/*leaderboard*.mjs`, `scripts/audit-ranked-replay.mjs` | Worker 2 | none |
| `dist/app-tournament.js`, `dist/app-reports.js`, `dist/app-reveal.js`, `dist/match-reveal.js`, `dist/tournament-story.js`, `dist/app-run-history.js`, `dist/app-replay.js`, `dist/app-run-comparison.js`, `dist/run-comparison.*`, `dist/app-actions.js`, `dist/app-ui.js`, `dist/index.html`, `dist/styles.css`, new `dist/result-card.js` and its UI module | Worker 3 | Workers 1 and 2 add scoped rules beside their own sections of `styles.css` |
| `data/`, `dist/player-bios-data.js`, `dist/player-biography.js`, `dist/player-records.js`, `dist/player-explorer.js`, `dist/app-player-explorer.js`, `dist/portraits/`, `dist/trait-data.js` `CAREER_PROFILES`, `server/catalog*.mjs`, `server/historical.mjs`, `server/all-time.mjs`, `server/legends.mjs`, `scripts/import-*`, `scripts/ratings/`, `dist/app-storage.js`, `dist/browser-saves.js`, `dist/portable-save.js` | Worker 4 | Worker 2 additive ranked-run messages in `app-storage.js` |
| `dist/run-history.js`, `dist/career.js` | Worker 3 (read-only use expected) | none may change the report shape without a `HISTORY_VERSION` decision |

Shared files, additive only:

| File | Rule |
| --- | --- |
| `dist/content.js` | Keys only in your own namespaces. |
| `dist/app-events.js`, `dist/app-markup.js`, `dist/engine.js` exports | Add handlers, helpers or re-exports; do not reorder or rewrite existing ones. |
| `scripts/browser-assets.mjs` and asset lists in `tests/pages.test.mjs`, `tests/cloudflare.test.mjs`, `tests/offline.test.mjs` | Append new browser assets. |
| `package.json` scripts, `.github/workflows/pages.yml` | Append; Worker 2 may change the leaderboard job. |
| `README.md`, `AGENTS.md` | Edit only the statements your change makes true or false. |
| `tests/refactor-fixtures.json`, `tests/fixtures/ruleset-guard.json` | Regenerate; never hand-edit. The integrator regenerates after merging. |
| `reports/` | New dated files only; earlier reports keep their scope. |

### Start order

All four workers may start immediately from the coordinator head. No stagger is required: the overlaps are covered by the ownership rules above.

- Worker 2 commits its output-preserving engine optimisation as a separate early commit, so the integrator can merge it first.
- Worker 1 keeps rule edits in `engine-planning.js`, `engine-match.js` and `engine-tournament.js` minimal and isolated in their own commits for the same reason.
- Worker 4 captures its save fixtures on its own branch, which still carries the coordinator identity.

Integration merge order: Worker 2, Worker 4, Worker 1, Worker 3. Worker 2's commits leave the guard unchanged, Worker 4's change the catalogue release and Worker 1's change the rules; Worker 3 builds on the final engine. After the merges, regenerate the guard once and the characterization fixtures once.

### Regenerating shared fixtures

```bash
node scripts/ruleset-guard.mjs --write
node --input-type=module -e "import {captureCharacterization} from './tests/refactor-scenarios.mjs'; import {readFileSync,writeFileSync} from 'node:fs'; const f=JSON.parse(readFileSync('tests/refactor-fixtures.json')); f.observations=await captureCharacterization(); writeFileSync('tests/refactor-fixtures.json', JSON.stringify(f,null,2)+'\n');"
```

Review every changed observation name in the diff and explain it in the commit message.

## Integration verification plan

Run from the merged tree and record results in `/home/amicablepigeon/Projects/firstmate/data/test-baselines/11-0-0/<sha>.md`.

1. `npm run check`, `npm test`, `npm run test:full`.
2. `npm --prefix backend ci`, `npm run test:leaderboard:worker`, `npm run audit:ranked`; compare replay CPU with the coordinator measurement.
3. Replay validation across versions: `tests/ruleset-guard.test.mjs` replays the current transcripts and rejects the retired `b8e6c0b` identity with `409 version_changed`; confirm the old board still lists through `/v1/boards/versions`.
4. Comparative balance: both full audits and `compare-balance.mjs` against `reports/release-pass-baseline-2026-12-24.json`. Include the table in the PR body, and the fresh-cohort rerun for any WARN.
5. Save compatibility: Worker 4's fixtures from the coordinator identity load as backups, Best runs or Career entries; portable backups still import.
6. Production builds: `npm run build`, `npm run build:pages`, `npm run build:cloudflare`, then the static preview checks in `docs/github-pages.md` and `docs/cloudflare-pages.md`.
7. Browser checks in CI (`.github/workflows/pages.yml`); inspect every failed job before marking the PR ready.
8. After screenshots at 1440×1000 and 390×844 of the same four views as the before set: drafting, team management (match preparation), tournament summary and leaderboard. Store them under `/home/amicablepigeon/Projects/firstmate/data/captain-files/eleven-release/after/` and link both sets in the PR body.

## Before evidence

Stored in `/home/amicablepigeon/Projects/firstmate/data/captain-files/eleven-release/before/`: the raw baseline audits, the comparison against itself, and screenshots of drafting, team management, the tournament summary and the leaderboard at desktop and mobile widths. The leaderboard screenshots use a local, synthetic in-memory board with no account or remote service.
