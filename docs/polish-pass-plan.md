# Polish pass plan · 25 December 2026

This is the contract for the five polish-pass workers and the integration job. It is based on `68dd9db` (PR #28). The coordinator branch `fm/ep-01-coordinator` adds only the shared foundation described under [Shared foundation](#shared-foundation). Seeded outcomes, the ruleset guard, the catalogue, existing saves and leaderboard data are unchanged on this branch.

Workers commit locally on their own branches from the coordinator head. They do not push or open pull requests. The integration job merges all five, runs the [verification plan](#integration-verification-plan) and opens the single pull request.

The scope is strict: improve what exists. No new game modes, challenges, achievements, collections, currencies, progression, traits, captain attributes or other mechanics. No new runtime dependencies, framework changes or unneeded refactoring. Ratings and balance coefficients change only when a paired measurement shows a better decision, never to meet a number. Validation thresholds and existing test coverage are never weakened.

## What the inspection found

- **The draft-depth result does not replicate.** On the release-pass seeds the Profile draft (Quick Draft's own estimate) takes a strictly lower game rating on 67 of 1,280 picks (5.2%) and gains +0.052 match points per tournament over a pure rating draft (95% interval −0.010 to +0.114). Those are the two failing draft-depth rows of PR #28: the lower-rated share is below its 6% floor and the interval includes zero. On 256 fresh seeds (offset 4096) the same rules give 69 lower-rated picks (5.4%) and **−0.023 [−0.096, +0.051]**. The PR #28 gain was within noise. Worker 1 starts from this.
- **Why Quick Draft rarely passes up rating.** `draftEstimates` adds a composition term that spreads candidates by a median of about 19 Elo; the median gap between the two best eligible ratings in an offer is 34 ([draft depth report](../reports/draft-depth-2026-12-25.md)). Half of the ideal specialist placement is counted (`PLACEMENT_WEIGHT`), undrafted slots and opponents are average rosters, and the reserve's fatigue role is valued only through `draftValue`'s fixed rotation pattern. Whether these assumptions undervalue useful players is the open question, not the bonus sizes.
- **Swiss Normal sits below its band.** The full difficulty audit on `68dd9db` reproduces the integration report exactly (exceptional assignment hash `6f3a6679…3c9e5db7`), with all six perfect-run rates inside their bands. On fresh seeds (offset 20000) Swiss Normal falls to 3.6% and round-robin Master to 0.8%. Pooled over 2,000 squads Swiss Normal is 4.45% against its 5–10% band, and round-robin Master is exactly 1.00% (see [Baseline](#baseline-on-68dd9db)).
- **Every rules or catalogue change used to retire every active save.** `validSave` requires the exact `RULES_VERSION` and catalogue release, so PR #28 moved every unfinished game to a backup. The captain has asked for no further save retirement. The foundation adds a validated carry-forward path (see [Save compatibility](#save-compatibility)). Measured on 72 probe saves, a draft-only rules change carries all of them forward; a condition-steering change carries drafts and unplayed tournaments, but no tournament with a played round.
- **Opponent policy is already tournament-scoped.** Tournaments record `opponentPolicy`, and `validOpponentPolicy` keeps `historical-fields-1` saves valid. Opponent decision changes can use the same mechanism to leave registered tournaments untouched.
- **Replay cost.** A ranked replay takes a median of 240–280 ms of local workerd CPU after the PR #28 optimisation (see [Before evidence](#before-evidence)). PR #28's profile named planner search and neutral boards in `dist/engine-planning.js`, match-point distributions in `dist/engine-match.js` and tournament cloning as the hot paths; Worker 5 profiles again before optimising.
- **The leaderboard is built but not deployed.** `docs/leaderboard-deployment-checklist.md` lists the Cloudflare account, OAuth and Workers Paid steps the owner still has to take. Nothing in this pass provisions or deploys them.

## Shared foundation

These exist on the coordinator branch before parallel work starts. None changes a seeded outcome: `tests/fixtures/ruleset-guard.json` and `tests/refactor-fixtures.json` are byte-for-byte unchanged.

| Path | Purpose |
| --- | --- |
| `dist/engine-save.js` `carryForward`, `explainCarryForward`, `carriedForward` | An active save from an earlier identity listed in `SAVE_UPGRADES` continues under the current identity only if it validates in full and, once rounds are played, the current rules replay them exactly. `restoreSave` (browser load and portable import) uses it. Completed, ranked, legacy and retired-daily saves keep their existing paths. |
| `dist/engine-tournament.js` `replayTournament`, `startTournament(…, policy)` | Rebuilds a stored tournament from its seed, registered squad, recorded opponent policy and the lineups the user played. The new optional `policy` argument defaults to `OPPONENT_POLICY`. |
| `dist/engine-rules.js` `SAVE_UPGRADES` | The list of earlier released identities that may carry forward, with an `approval` note when active saves would still retire. Empty on this branch. |
| `dist/app-storage.js`, `copy.storage.carriedForward` | Keeps the original of a carried-forward save as a numbered backup and tells the player. Never shown while the list is empty. |
| `scripts/capture-active-saves.mjs`, `tests/fixtures/polish-pass-saves.json.gz` | Eight version-4 saves captured under the `68dd9db` identity: a partial draft, a complete undrafted squad, tournaments at rounds 0, 5 (Swiss), 6 (round robin) and 10, a completed game and a ranked run. |
| `tests/save-carry-forward.test.mjs` | Fails when the identity changes without a `SAVE_UPGRADES` entry for the captured identity, or when a captured active save would retire without a recorded approval. Also checks exact replay, tampering, manual board orders in both formats, portable imports and the ineligible cases. |
| `scripts/audit-carry-forward.mjs` | Captures 72 probe saves (every field, drafts and rounds 0, 1, 3, 6, 10) in one tree and reports, in another, how many would carry forward and why the rest would not. |
| `scripts/audit-difficulties.mjs` `trials` | The report now lists every tournament's result, so two trees can be compared tournament by tournament. Summaries and hashes are unchanged. |
| `scripts/compare-balance.mjs` `--main-difficulty`, `--main-drafts` | Adds PAIRED rows: candidate minus main on identical seeds, for each difficulty field and cohort and each draft policy. |
| `reports/polish-pass-baseline-2026-12-25.json`, `reports/polish-pass-confirmation-2026-12-25.json` | Metrics from the baseline and confirmation audits on `68dd9db`, with the unchanged acceptance ranges. |

No other interface is required up front. Each worker's new modules belong to that worker alone (see the [ownership table](#file-ownership-and-dependencies)).

## Deterministic balance method

### Seed sets

All seeds are fixed formulae and the worker count never changes results. Every audit freezes and hashes its module graph before drafting.

| Use | Cohort | Draft seed | Tournament seed |
| --- | --- | --- | --- |
| Difficulty, baseline | 10,000 Quick Draft squads, top decile by mean `draftValue` (1,000) plus the first 200 ordinary drafts; offset 0 | `(0x44524146 + (offset + index) * 997) >>> 0` | `(0x544f5552 + (offset + trial) * 1009) >>> 0` |
| Difficulty, confirmation | Same, `--offset 20000`. Disjoint from offset 0 and from PR #28's offset 1000 cohort | same | same |
| Draft strategy, baseline | 256 trials, offset 0, policies rating, profile, coverage | `(0x1bfda550 + (offset + i + 1) * 997) >>> 0`, separate stream per pick | `(0x544f5552 + (offset + i) * 1009) >>> 0` |
| Draft strategy, confirmation | Same, `--offset 4096` | same | same |
| Ruleset guard | One Quick Sim and one ranked run per field | `(0x11000001 + i * 7919) >>> 0` | ranked `(0x52414e4b + i * 104729) >>> 0` |
| Save probe | 2 trials per field: a draft plus rounds 0, 1, 3, 6 and 10 | `scripts/audit-carry-forward.mjs` | same |

Develop on the baseline seeds or smaller runs. A claimed improvement must also hold on the confirmation seeds, which no worker tunes against: run them once per candidate, at the end, and report both. If a result holds on one set and not the other, report it as not established.

### Paired comparison against main

Every balance-sensitive candidate is compared with `68dd9db` on identical seeds. Produce main's raw reports once from a clean copy of the coordinator commit, whose outcomes equal main:

```bash
git -C <your worktree> archive fm/ep-01-coordinator | tar -x -C <empty directory>
# run the audit commands below in that directory for main, and in your worktree for the candidate
node scripts/audit-difficulties.mjs --pool 10000 --runs 1000 --overall 200 --workers 6 --output difficulty.json
node scripts/audit-drafts.mjs --runs 256 --workers 6 --output drafts.json
node scripts/compare-balance.mjs --baseline reports/polish-pass-baseline-2026-12-25.json \
  --difficulty difficulty.json --drafts drafts.json --main-difficulty main-difficulty.json --main-drafts main-drafts.json
```

The raw main reports for both seed sets are also kept, gzipped, under the [before evidence](#before-evidence). Use `--offset 20000` / `--offset 4096` and `reports/polish-pass-confirmation-2026-12-25.json` for the confirmation run. `compare-balance.mjs` exits 1 on any FAIL; PAIRED rows carry no status.

On this machine (12 cores, 6 workers) the difficulty audit takes about 6 minutes and the draft audit about 2. Wait until at least 4 GB of memory is free before a full audit and run audits one at a time.

### Baseline on `68dd9db`

Node 26.7.0, catalogue `92effab5…182f97be`, rules `career-traits-7/squad-profiles-4/olympiad-9/competitive-draft-2/era-balanced-1`, opponent policy `historical-fields-2`.

Difficulty. Exceptional means the top decile of 10,000 Quick Draft squads; ordinary means the first 200 drafts. Bands: Normal 5–10%, Master 1–3%, Grandmaster 0–0.5%.

| Format | Difficulty | Exceptional 11–0–0, offset 0 [Wilson 95%] | Offset 20000 [Wilson 95%] | Pooled (2,000) [Wilson 95%] | Exceptional mean wins (0 / 20000) | Ordinary mean wins (0 / 20000) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Modern Swiss | Normal | 53 (5.3%) [4.1–6.9] | 36 (3.6%) [2.6–4.9] | **4.45% [3.63–5.44]** | 8.59 / 8.43 | 7.55 / 7.66 |
| Modern Swiss | Master | 13 (1.3%) [0.8–2.2] | 13 (1.3%) [0.8–2.2] | 1.30% [0.89–1.90] | 7.69 / 7.65 | 6.88 / 6.71 |
| Modern Swiss | Grandmaster | 3 (0.3%) [0.1–0.9] | 0 (0.0%) [0.0–0.4] | 0.15% [0.05–0.44] | 6.79 / 6.82 | 5.88 / 5.97 |
| Early round robin | Normal | 65 (6.5%) [5.1–8.2] | 69 (6.9%) [5.5–8.6] | 6.70% [5.69–7.88] | 8.57 / 8.59 | 7.56 / 7.46 |
| Early round robin | Master | 12 (1.2%) [0.7–2.1] | 8 (0.8%) [0.4–1.6] | 1.00% [0.65–1.54] | 7.37 / 7.40 | 6.08 / 5.99 |
| Early round robin | Grandmaster | 2 (0.2%) [0.1–0.7] | 2 (0.2%) [0.1–0.7] | 0.20% [0.08–0.51] | 5.82 / 5.89 | 4.58 / 4.74 |

Exceptional assignment hashes: `6f3a6679…3c9e5db7` (offset 0, identical to the PR #28 integration run) and `72ce4c6c…6d0bef0e` (offset 20000).

On the fresh seeds main fails Swiss Normal (3.6%, interval below the band) and warns on round-robin Master (0.8%). Pooled, Swiss Normal is 4.45%, below its 5% floor; PR #28's offset 1000 cohort (48 of 1,000) pools to 4.57% over 3,000 squads. Round-robin Master pools to exactly 1.00%, the floor. The perfect-run target is therefore not currently maintained for Swiss Normal; restoring it is a Worker 2 deliverable.

Draft strategy (256 paired seeds each, 1,280 picks per policy):

| Measure | Baseline seeds (offset 0) | Confirmation seeds (offset 4096) | Target |
| --- | ---: | ---: | --- |
| Profile picks strictly below the highest eligible rating | 67 (5.2%) | 69 (5.4%) | 6–35% |
| Profile paired MP over rating, six-field mean [95%] | +0.052 [−0.010, +0.114] | −0.023 [−0.096, +0.051] | ≥ +0.05, interval above 0 |
| Worst field for Profile | −0.035 (round robin Normal) | −0.074 (Swiss Grandmaster) | ≥ −0.15 |
| Coverage paired MP over rating | +0.041 [−0.006, +0.088] | −0.036 [−0.093, +0.022] | |
| Squads different from the rating draft (Profile) | 71 of 256 | 78 of 256 | |
| Assignments hash | `f55987f6…6ef366d2` | `f07a5009…3e7cfbac` | |

| Format | Difficulty | Rating MP (0 / 4096) | Profile change, offset 0 [95%] | Profile change, offset 4096 [95%] |
| --- | --- | ---: | ---: | ---: |
| Swiss | Normal | 17.79 / 17.82 | +0.137 [−0.024, +0.297] | −0.047 [−0.246, +0.153] |
| Swiss | Master | 16.42 / 16.67 | +0.027 [−0.121, +0.176] | −0.051 [−0.203, +0.102] |
| Swiss | Grandmaster | 15.09 / 15.09 | +0.129 [−0.047, +0.305] | −0.074 [−0.261, +0.112] |
| Round robin | Normal | 18.00 / 18.08 | −0.035 [−0.112, +0.041] | −0.051 [−0.150, +0.049] |
| Round robin | Master | 15.96 / 15.72 | +0.023 [−0.077, +0.124] | +0.039 [−0.077, +0.155] |
| Round robin | Grandmaster | 13.02 / 13.55 | +0.031 [−0.092, +0.155] | +0.047 [−0.081, +0.175] |

The two failing PR #28 rows are the lower-rated share (5.2% against the 6% floor) and the Profile gain's interval (lower bound −0.010 against 0). The Quick Draft lower-rated rate in the captain's brief is the first row.

### Acceptance

The ranges in `scripts/compare-balance.mjs` are unchanged and may not be loosened.

| Check | Rule |
| --- | --- |
| Exceptional perfect-run rate, six fields | The pooled rate over both seed sets (2,000 squads) lies inside the band. Main currently fails this for Swiss Normal (4.45%); every other field passes. A change outside Worker 2's difficulty correction must not move any pooled rate out of its band or further from it. |
| Ordinary Quick Draft mean wins | Within ±0.35 of the baseline on both seed sets, unless the change is a deliberate, reported difficulty correction. |
| Draft-depth rows | Reported on both seed sets. They are evidence, not targets: a candidate is accepted when its paired gain over **main's Profile draft** is positive on the pooled 512 seeds with the interval above zero, it does not lose on either set, and rating still matters (gain over rating at most +0.6). A candidate that raises the lower-rated share by choosing worse squads is rejected. |
| Difficulty distinction | Mean wins strictly decrease Normal → Master → Grandmaster in every format and cohort, on both seed sets. |
| Determinism | Unchanged rulesets reproduce the guard exactly; identical inputs give identical outcomes; forecasts equal simulation. |

Do not meet any row by adding variance, inflating trait bonuses or reducing the weight of historical playing strength.

## Identity, catalogue and replay versions

Any change that can alter a seeded draft, a tournament outcome or a replayed ranked score needs a new identity, and `node scripts/ruleset-guard.mjs --write` in the same commit. Presentation, copy, performance and validation-message changes need none and must leave `tests/fixtures/ruleset-guard.json` byte-for-byte unchanged.

| Change | Bump (next value) | Owner |
| --- | --- | --- |
| Trait effects, definitions, `TRAIT_BONUS_CAP`, random trait rolls, career trait assignments | `TRAIT_RULESET` in `dist/traits.js` (`career-traits-8`) | Worker 1; Worker 3 rides the same bump for a sourced assignment correction |
| Condition steering (`contextWeights`, `STEERING_PULL`, `matchContext`) | `SIMULATION_RULESET` (`olympiad-10`) | Worker 1 |
| Board probabilities, fixtures, colours, pairings, scoring, AI and recommended reserve planning, round simulation | `SIMULATION_RULESET` (`olympiad-10`), or the opponent policy for opponent-only decisions (below) | Worker 2 |
| Styles, presets, stamina, fatigue, form, consistency, `profileOutlook` | `PROFILE_RULESET` in `dist/player-profile.js` (`squad-profiles-5`) | Worker 2 |
| Offer weights, `draftValue`, `draftEstimates`, `conditionOutlook`, `squadConditionValue`, `rankedCandidates`, `completeDraft` | `DRAFT_RULESET` (`competitive-draft-3`) | Worker 1 |
| Opponent field selection or opponent-only lineup decisions | `OPPONENT_POLICY` (`historical-fields-3`), keeping `historical-fields-1` and `-2` behaviour for registered tournaments | Worker 2 |
| Catalogue facts: ratings, federations, identities, snapshots, Legends | Catalogue release changes automatically; `CATALOGUE_FORMAT` only for selection-rule changes | Worker 3 |
| Ranked action set or wire format | `RANKED_VERSION` (`2`); not expected | Worker 5 |
| Saved game or report shape | `SAVE_VERSION`, `HISTORY_VERSION`; not planned. Ask firstmate first | none |
| Era rating mapping | `RATING_RULESET`; not planned | none |

Rules for every bump:

1. Each constant changes at most once in the integrated pull request. Two workers who need the same constant use the same next value; the integrator keeps one.
2. In the same commit run `node scripts/ruleset-guard.mjs --write`, regenerate `tests/refactor-fixtures.json` (see [regeneration](#regenerating-shared-fixtures)) and correct the version strings in `README.md`, `AGENTS.md` and `data/traits.md`.
3. Add the `68dd9db` identity to `SAVE_UPGRADES` (both phases) and run `tests/save-carry-forward.test.mjs` and the save probe (see below). Workers may add the entry on their branch to run the test; the integrator keeps one entry.
4. Leaderboard: boards are keyed by difficulty, catalogue release, rules, opponent policy and replay version, so a bump opens new boards. Accepted entries on old boards are never rescored or deleted and stay browsable through `/v1/boards/versions`. An unsubmitted ranked run under the old identity receives `409 version_changed` and stays a local game and report. The checklist's pending-run drain applies before deployment.
5. Never retire an identity that was not released. When branches each rewrote the guard, restore the coordinator fixture and run `--write` once on the merged tree.

### Save compatibility

The captain's rule is that no change may invalidate existing saves without approval.

`SAVE_UPGRADES` lists the earlier identity. `restoreSave` then carries an unfinished save forward only when nothing it has recorded would differ under the new identity:

| Saved phase | Carries forward when | Typically survives |
| --- | --- | --- |
| Draft | It validates under the new rules and catalogue (offer, picks, traits, profiles). | Every rules change; catalogue changes that keep its offer's top five |
| Tournament | It validates and `replayTournament` reproduces every recorded field from the seed and the user's played lineups. | Draft-rule, copy, UI and performance changes; any change at round 0 that leaves registration unchanged |
| Results | Never: the report was recorded in Best runs and Career when it finished, under its own identity. | — |
| Ranked | Never: its ticket is bound to the server identity. It stays a local game. | — |

Measured on the 72 probe saves with two hypothetical candidates:

| Candidate | Drafts | Round 0 | Round 1 | Round 3 | Round 6 | Round 10 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `PLACEMENT_WEIGHT` 0.6, `competitive-draft-x` | 12/12 | 12/12 | 12/12 | 12/12 | 12/12 | 12/12 |
| `STEERING_PULL` 2, `olympiad-x` | 12/12 | 12/12 | 1/12 | 0/12 | 0/12 | 0/12 |

What this means for each kind of change:

- **Save-safe:** draft estimates and Quick Draft (`DRAFT_RULESET`), presentation, copy, biographies, trait rationales, performance, leaderboard and storage handling. These need no approval.
- **Tournament-scoped:** an opponent-only decision change gated on the tournament's recorded `opponentPolicy` leaves registered tournaments on their original behaviour, so their saves stay valid without carry-forward. New tournaments and ranked runs use the new policy. The previous policy's code path stays until a later release retires it deliberately.
- **Save-invalidating:** anything that changes played rounds of registered tournaments: simulation arithmetic, condition steering, fatigue, traits, profiles, and catalogue corrections that change any sampled field or a drafted player's ratings. These are isolated and approved first.

Procedure for a save-invalidating change:

1. Put it in its own commit(s) at the tip of the branch, after every save-safe commit, so the integrator can merge the rest without it.
2. Measure it: `tests/save-carry-forward.test.mjs` names the captured saves that would retire, and `node scripts/audit-carry-forward.mjs --check <probe>` gives the probe table (the `68dd9db` probe is in the before evidence).
3. Append `needs-decision` to your status file with the change, its measured benefit on both seed sets and the probe table. Firstmate obtains the captain's decision.
4. If approved, record it in the `SAVE_UPGRADES` entry's `approval` field (who approved, what retires, the date). If not, drop the commit.

Players whose save does retire keep it as a numbered backup, and completed games stay in Best runs and Career, as today.

## Data ownership boundary

- **Worker 3 changes facts and writing:** catalogue data, identities, federations, biographies, records, career-trait citations and rationale notes, trait display names and descriptions wording (not their numbers), and the wording of player-facing copy.
- **Workers 1 and 2 change decisions and simulation:** draft estimates, steering, trait and profile numbers, planners, fixtures, opponent selection and difficulty. They never change a historical fact; a mechanic change that makes existing copy false updates that copy in the same commit and says so in the message.
- **Worker 4 changes presentation:** markup, layout, styles, interaction and which existing information is shown where. New UI text goes into `dist/content.js` under Worker 4's keys.
- **Worker 5 changes reliability and performance:** output-preserving optimisation, leaderboard client/server error handling, storage failure handling, builds and deployment documentation.
- A `CAREER_PROFILES` `traitId` change is both a fact and a mechanic. Worker 3 may propose it only with a reliable source, in an isolated commit under `career-traits-8`; it is save-invalidating for saves containing that player.
- Biography, trait rationale and copy changes do not change the catalogue release (they are outside its fingerprint). Changing `data/*.json` catalogue sources does.

## Worker 1 · Drafting strategy and gameplay balance

Size: **large**.

Goal: Quick Draft and the Classic estimates make demonstrably better picks, including a lower-rated player when the squad and the specialist conditions make that the stronger choice.

Deliverables:

1. Report `reports/draft-quality-2026-12-NN.md`: reproduce both draft rows above; explain why Quick Draft passes up rating on only 5.2% of picks; and identify concrete situations where the current estimate undervalues a useful player: specialist placement given the visible board conditions, the reserve's fatigue role and rotation partners, counter interactions, style and condition mix against the likely fields, consistency and form.
2. Changes to existing decision logic only: `draftValue`, `draftEstimates`, `conditionOutlook`, `squadConditionValue`, `PLACEMENT_WEIGHT`, the reserve and placement assumptions, and condition steering if a measured improvement needs it. No trait bonus increases, no new randomness, no new traits or mechanics. Historical rating keeps its weight: the rating-still-matters row must pass.
3. Version bumps per the [table](#identity-catalogue-and-replay-versions); `DRAFT_RULESET` changes are save-safe, steering changes are save-invalidating and follow the approval procedure.
4. Any audit policy needed to express the improved strategy in `scripts/audit-drafts.mjs`, with its paired comparison.
5. If the estimate changes what Classic shows, update the pure data in `dist/squad-strategy.js` and leave markup to Worker 4 (see the ownership table for the minimal exception).

Acceptance:

- The draft acceptance rule above on both seed sets, with the paired PAIRED rows against main in the report.
- All difficulty rows hold (Quick Draft changes the exceptional cohort, so this is measured, not assumed).
- At least three unit-tested concrete offers with fixed traits, profiles and squads where the improved estimate makes a different, better pick than main's, with the reason visible in `draftEstimates` output. Keep the three PR #28 cases passing or explain each change.
- Forecasts equal simulation; planners never see future results or daily swings; Expert never exposes rating-derived ranks or estimates.
- `npm run check`, `npm test`, the guard and `tests/save-carry-forward.test.mjs` pass.

Tests: `tests/squad-strategy.test.mjs`, `tests/audit-drafts.test.mjs`, `tests/traits.test.mjs`, `tests/player-profile.test.mjs` (`conditionOutlook` only), additive cases in `tests/engine.test.mjs`, regenerated fixtures.

## Worker 2 · Tournament simulation and difficulty

Size: **large**.

Goal: no unrealistic or inconsistent outcomes, no unintended advantages, and better opponent decisions where a measured weakness exists, with the three difficulties as distinct as now.

Deliverables:

1. Audit report `reports/simulation-audit-2026-12-NN.md` covering both formats and all three difficulties: board probabilities and the draw model, White advantage, condition selection per board, colour allocation, Swiss pairings and round-robin schedules, opponent field selection, AI lineup and reserve decisions, fatigue accumulation and recovery, form and consistency swings, board order, tie-breaks and standings. For each finding: evidence, a fix or a justification.
2. Fixes for inconsistencies (for example a calculation that differs between forecast, planner and simulation) and improvements to opponent decisions where a paired measurement shows a weakness, such as rotations that leave tired players on board one or reserves that never play.
3. Prefer tournament-scoped changes: gate opponent-only decision changes on the tournament's recorded `opponentPolicy` (`historical-fields-3`) so registered tournaments replay unchanged. Changes to shared simulation arithmetic are save-invalidating and follow the approval procedure.
4. Difficulty: bring Swiss Normal's pooled perfect-run rate (4.45% on main) into its 5–10% band and keep round-robin Master (1.00%) at or above its floor, without moving the other fields or the Normal → Master → Grandmaster gaps. The 12 December calibration tuned only opponent selection; prefer that lever (`historical-fields-3`, previous policies kept for registered tournaments), which is save-safe. Do not otherwise make the game easier or harder.
5. `audit-simulation.mjs` / `audit-balance.mjs` checks for any new invariant you rely on.

Acceptance:

- Six perfect-run rows and six ordinary rows on both seed sets per the [acceptance](#acceptance) table, with PAIRED rows against main.
- Unchanged rulesets reproduce the guard exactly; forecasts equal simulation; previews and recommendations stay pure.
- Every opponent decision change has a paired measurement showing the weakness and its fix.
- `npm run check`, `npm test`, `FULL_TEST=1 node --test tests/engine.test.mjs`, the guard and `tests/save-carry-forward.test.mjs` pass.

Tests: additive cases in `tests/engine.test.mjs`, `tests/difficulties.test.mjs`, `tests/difficulty-audit.test.mjs`, `tests/balance-audit.test.mjs`, `tests/captaincy.test.mjs`, regenerated fixtures.

## Worker 3 · Historical accuracy and writing quality

Size: **large**.

Goal: every fact the game shows is supported by its cited source, and the writing reads like a knowledgeable chess writer.

Deliverables:

1. Audit report `reports/history-audit-2026-12-NN.md` continuing the [25 December data audit](../reports/data-audit-2026-12-25.md): all 116 career-trait rationales against their cited sources; player identities and cross-era links; federations and affiliations; ratings against pinned sources; biographies, career profiles and Olympiad appearances. List every correction with its source, and everything flagged but left unchanged.
2. Corrections only with reliable sources. Unsupported claims are removed or qualified, never replaced with unsourced text. Missing data stays missing. No new content categories.
3. Writing: refine biographies, tournament narratives, match summaries, reveal commentary and interface copy in `dist/content.js` and the existing content records. Remove repetition, generic AI-style phrasing, dramatisation and explanations that repeat the interface, following [WRITING_STYLE.md](../WRITING_STYLE.md). Keep numerical rules and source qualifications intact.
4. Separate commits: writing and rationale changes (save-safe) first; catalogue data corrections (`data/*.json`, catalogue release) next, measured with the save probe; any `traitId` change last, under `career-traits-8`, following the approval procedure.

Acceptance:

- Every factual change cites a reliable source in the report; nothing fabricated.
- `tests/data-integrity.test.mjs`, `tests/player-biography.test.mjs`, `tests/catalog.test.mjs`, `tests/historical.test.mjs`, `tests/legends.test.mjs` and `tests/traits.test.mjs` pass; text-only commits leave the guard and catalogue release unchanged.
- A short before/after sample of rewritten passages in the report.

Tests: additions to the tests above for each corrected fact and identity; regenerated markup fixtures where copy appears in `tests/refactor-fixtures.json`.

## Worker 4 · UI, mobile and player experience

Size: **medium–large**.

Goal: the existing scorebook is easier to read and use on desktop, tablet and phone, with fewer words and interactions.

Deliverables:

1. Drafting: readable offer cards, candidate comparison, specialist placement and lineup management at 320, 390, 820 and 1440 px; make the existing trade-offs (rating against squad fit, rest against strength) quicker to read without adding panels.
2. Tournament: standings, match reveals, decisive-board summaries, post-tournament review and result cards: visual hierarchy, typography and spacing within the established identity and navigation.
3. Accessibility audit: keyboard order and focus, dialog focus return, landmarks, labels, contrast in both themes, reduced motion, scrolling and clipping. Fix what fails.
4. Remove redundant text and unnecessary clicks; new UI text in `dist/content.js` under Worker 4's keys.
5. After screenshots matching the [before set](#before-evidence).

Acceptance:

- No change to the guard, saves, reports or catalogue.
- Keyboard-only paths through drafting, match preparation, reveal, results and sharing.
- Before and after screenshots at desktop, tablet and mobile for each view; no horizontal page scroll at 320 px.
- Expert still hides rating-derived ranks and estimates.

Tests: update `tests/result-card.test.mjs`, `tests/match-reveal.test.mjs`, `tests/tournament-story.test.mjs` and markup entries in `tests/refactor-fixtures.json`; browser checks only where a change needs one to prove it (`scripts/browser-*-qa.mjs`).

## Worker 5 · Leaderboard, reliability and performance

Size: **medium**.

Goal: faster replay with identical outcomes, a leaderboard and storage layer that fail clearly and recover, and builds that are ready to deploy.

Deliverables:

1. Output-preserving optimisation of the replay path: profile first, then reduce repeated planner work, neutral projections, cloning and allocations. Commit engine-file changes (`engine-planning.js`, `engine-match.js`, `engine-tournament.js`, `engine-fixtures.js`) first, as one isolated commit, and report it so Worker 2 can merge it (see [start order](#start-order)).
2. Equivalence: `tests/ranked-replay-equivalence.test.mjs` and the guard unchanged; add a check that replays the 72 probe tournaments with `replayTournament` and compares with the stored saves.
3. Leaderboard: error handling, submission recovery after lost responses, version compatibility (retired identities, new boards after a bump), deployment readiness. Document the remaining owner configuration in `docs/leaderboard-deployment-checklist.md`. No provisioning, deployment or credentials.
4. Reliability: historical leaderboard preservation, local save integrity, the carry-forward notice and backup path, offline cohort updates, portable backups and storage-failure handling (quota, blocked storage, locks).
5. Production builds: `npm run build:pages` and `npm run build:cloudflare` with their preview checks; `npm run build` for Sites if backend dependencies are installed.

Acceptance:

- Guard and all replay equivalence tests unchanged; replay CPU measured with `npm run audit:ranked` before and after on the same machine and load, plus the in-process figure in the before evidence.
- Every server error code has player-facing copy and a test.
- `npm test`, `npm run test:leaderboard:worker` and both static build test suites pass.

Tests: `tests/leaderboard*.test.mjs`, `tests/ranked-*.test.mjs`, `tests/browser-saves.test.mjs`, `tests/portable-save.test.mjs`, `tests/offline.test.mjs`, `tests/pages.test.mjs`, `tests/cloudflare.test.mjs`, `scripts/test-leaderboard-worker.mjs`.

## File ownership and dependencies

Only the owner may restructure a file. Others make small, additive edits and describe them in the commit message so the integrator can reapply them.

| Files | Owner | Others |
| --- | --- | --- |
| `dist/engine-draft.js`, `dist/squad-strategy.js`, `dist/traits.js`, `dist/trait-data.js` `TRAITS` numbers, `scripts/audit-drafts.mjs`, `scripts/audit-captaincy.mjs` | Worker 1 | Worker 3 edits `TRAITS` names and description wording only, never numbers |
| `dist/engine-planning.js`, `dist/engine-match.js`, `dist/engine-tournament.js`, `dist/engine-fixtures.js`, `dist/tournament-difficulties.js`, `dist/tournament-formats.js`, `dist/tournament-rules.js`, `scripts/audit-difficulties.mjs`, `scripts/audit-simulation.mjs`, `scripts/audit-balance.mjs` | Worker 2 | Worker 5: one early output-preserving commit; Worker 1: the `contextWeights` call site only |
| `dist/player-profile.js` | Worker 2 (fatigue, form, consistency, styles, `profileOutlook`) | Worker 1: `conditionOutlook` and `CONDITIONS` only |
| `dist/engine-rules.js` | Integrator | Workers 1 and 2 bump their constants; any worker may add the `68dd9db` `SAVE_UPGRADES` entry |
| `dist/engine-save.js`, `dist/engine-catalogue.js` | Worker 2 (validation of rule changes, field caches) | Worker 5 output-preserving caches; carry-forward logic unchanged without firstmate |
| `data/`, `server/catalog*.mjs`, `server/historical.mjs`, `server/all-time.mjs`, `server/legends.mjs`, `scripts/import-*`, `scripts/ratings/`, `dist/player-bios-data.js`, `dist/player-biography.js`, `dist/player-records.js`, `dist/player-explorer.js`, `dist/portraits/`, `dist/trait-data.js` `CAREER_PROFILES`, `dist/tournament-story.js` narrative helpers, `dist/match-reveal.js` commentary | Worker 3 | Worker 4 consumes their output; no other edits |
| `dist/app-*.js` except `app-leaderboard.js` and `app-storage.js`, `dist/index.html`, `dist/styles.css`, `dist/result-card.js`, `dist/run-comparison.*`, `dist/career.js` presentation | Worker 4 | Workers 1 and 2: the minimal edit a renamed engine field needs, in its own commit |
| `dist/ranked-run.js`, `dist/ranked-protocol.js`, `dist/leaderboard-client.js`, `dist/app-leaderboard.js`, `dist/app-storage.js`, `dist/browser-saves.js`, `dist/portable-save.js`, `dist/sw.js`, `dist/app-offline.js`, `server/leaderboard*.mjs`, `backend/`, `cloudflare/`, `drizzle/` (new migrations only), `docs/leaderboard*.md`, `docs/*-pages.md`, `scripts/*leaderboard*.mjs`, `scripts/audit-ranked-replay.mjs`, `scripts/build-*.mjs`, `scripts/offline-worker.mjs`, `scripts/browser-assets.mjs` | Worker 5 | Worker 4 may append assets to `browser-assets.mjs` |
| `dist/run-history.js` | none; read-only | A report shape change needs a `HISTORY_VERSION` decision from firstmate |

Shared files, additive only:

| File | Rule |
| --- | --- |
| `dist/content.js` | Worker 3 owns the wording of existing keys. Worker 4 adds keys for new or restructured UI and removes keys its UI no longer uses. Workers 1, 2 and 5 add keys only in `draft`/`strategy`/`planning`, `difficulty`, and `leaderboard`/`storage`/`offline` respectively, and change a value only when their change makes it false. |
| `dist/app-events.js`, `dist/app-markup.js`, `dist/engine.js` exports | Add handlers, helpers or re-exports; do not reorder or rewrite existing ones. |
| `package.json` scripts, `.github/workflows/pages.yml` | Append; Worker 5 may change build and leaderboard jobs. |
| `README.md`, `AGENTS.md`, `data/traits.md` | Edit only statements your change makes true or false. |
| `tests/refactor-fixtures.json`, `tests/fixtures/ruleset-guard.json` | Regenerate; never hand-edit. The integrator regenerates once after merging. |
| `tests/fixtures/polish-pass-saves.json.gz`, `tests/save-carry-forward.test.mjs` | Never re-record. Changes only with firstmate's agreement. |
| `reports/` | New dated files only; earlier reports keep their scope. |

### Start order

Workers 1, 3, 4 and 5 may start immediately from the coordinator head. Worker 2 may start immediately with its audit, measurements and changes outside the four engine files; it edits `engine-planning.js`, `engine-match.js`, `engine-tournament.js` or `engine-fixtures.js` only after Worker 5 has reported its output-preserving engine commit (or that it has none) and Worker 2 has merged that commit. This is the one stagger: both would otherwise restructure the same hot functions.

- Worker 5 commits the engine optimisation first and reports `working:` with its commit; firstmate relays it.
- Workers 1 and 2 keep any edit outside their own files minimal and in separate commits.
- Every save-invalidating commit sits at its branch tip.

Integration merge order: Worker 5, Worker 2, Worker 1, Worker 3, Worker 4. Worker 5 leaves the guard unchanged; Workers 2 and 1 change rules; Worker 3 changes data and text; Worker 4 presents the final engine and copy. After the merges, add the single `SAVE_UPGRADES` entry, regenerate the guard and characterization fixtures once, and rerun the audits.

### Regenerating shared fixtures

```bash
node scripts/ruleset-guard.mjs --write
node --input-type=module -e "import {captureCharacterization} from './tests/refactor-scenarios.mjs'; import {readFileSync,writeFileSync} from 'node:fs'; const f=JSON.parse(readFileSync('tests/refactor-fixtures.json')); f.observations=await captureCharacterization(); writeFileSync('tests/refactor-fixtures.json', JSON.stringify(f,null,2)+'\n');"
```

Review every changed observation in the diff and explain it in the commit message.

## Integration verification plan

Run from the merged tree; reuse or record results in `/home/amicablepigeon/Projects/firstmate/data/test-baselines/11-0-0/<sha>.md`.

1. `npm run check`, `npm test`, `npm run test:full` (with `--test-concurrency=1` when memory is short).
2. Save compatibility: add the `68dd9db` `SAVE_UPGRADES` entry; `tests/save-carry-forward.test.mjs`; `node scripts/audit-carry-forward.mjs --check` on the before probe. Every retiring group must have recorded approval. The release-pass fixtures (`tests/save-compatibility.test.mjs`) still back up or record.
3. Replay: `npm --prefix backend ci`, `npm run test:leaderboard:worker`, `npm run audit:ranked`; compare CPU with the before figures under similar load. For the performance-only commits, confirm guard and `tests/fixtures/ranked-replay-reference.json` equivalence on the merged tree before any rule change is merged.
4. Balance: both full audits on both seed sets, `compare-balance.mjs` with PAIRED rows against the before reports. Include the tables in the PR body.
5. Production builds: `npm run build:pages`, `npm run build:cloudflare` (+ preview checks in `docs/github-pages.md` and `docs/cloudflare-pages.md`), and `npm run build` when backend dependencies are installed.
6. Browser QA and mobile checks: `scripts/browser-qa.mjs` and the focused `browser-*-qa.mjs` scripts at desktop and 390 px, plus Worker 4's keyboard paths.
7. After screenshots of the same views and sizes as the before set, stored under `/home/amicablepigeon/Projects/firstmate/data/captain-files/eleven-polish/after/`.
8. The PR body lists before and after balance tables, replay CPU, historical corrections, screenshots, test results, approvals obtained and remaining limitations.

## Before evidence

Stored in `/home/amicablepigeon/Projects/firstmate/data/captain-files/eleven-polish/before/` (see its `NOTE.md`): the four raw baseline audits on `68dd9db`, the comparator run against itself, the save probe, ranked replay CPU, and screenshots of drafting, candidate comparison, lineup management and standings, match preparation, a match reveal, the post-tournament review and the result card at 1440×1000, 820×1180 and 390×844.

Replay cost on `68dd9db`, this machine, load average about 4:

| Measure | Result |
| --- | --- |
| `npm run audit:ranked`, local workerd CPU per replay (nine replays), two runs | median 280 ms and 240 ms; range 160–520 ms |
| Same, V8 profiler active samples | median 169 ms and 139 ms |
| In-process replay of the six guard transcripts × 5 (`replay-bench.mjs`) | median 170 ms CPU, p90 276 ms |

The figures are noisy on a shared machine. Worker 5 measures before and after in alternation under the same load.
