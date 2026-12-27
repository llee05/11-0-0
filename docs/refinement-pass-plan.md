# Refinement pass · 27 December 2026

This contract starts at `main`, `305ed933d43277e649f34df2bc1a901ea9a6b01a`, verified against GitHub. Read [the merged change](https://github.com/llee05/11-0-0/pull/29), its [plan](polish-pass-plan.md) and [integration report](../reports/polish-pass-integration-2026-12-26.md) together. The earlier plan used different worker numbers and allowed some ranked identity changes without approval. Use the assignments and approval rule below.

Branch from the committed `fm/er-01-coordinator` head in isolated worktrees. This foundation adds diagnostics, tests and measured baselines only. Engine, catalogue, saves, leaderboard, old reports and fixtures retain main's bytes. Workers er-02 through er-06 commit locally. Only er-07 integrates, reviews and prepares a single pull request.

Improve existing features only. Preserve historical qualifications, the scorebook, compatibility and both draft modes. No new gameplay, progression, traits, currencies, external services, deployment, credentials or spending. Follow [AGENTS.md](../AGENTS.md) and [the writing guide](../WRITING_STYLE.md). Preserve approved writing. Put interface text in `dist/content.js`, historical records in their existing sourced data and static shell copy in its existing HTML. No new narrative or instructions in gameplay scripts.

## What remains open

| Evidence on main | Assignment and boundary |
| --- | --- |
| [Draft depth](../reports/draft-depth-2026-12-25.md), [strategy](../reports/draft-strategy-2026-12-16.md) and [quality](../reports/draft-quality-2026-12-25.md) | W1 owns both persistent failures and the confirmation-only Coverage worst-field failure. Top-two gaps were 34/35 Elo at the median against a typical non-rating advantage under 20. Eight changes failed to establish better picks. Full placement plus best reserve lost 0.132 MP on baseline. Do not recycle it as an improvement. |
| Quick Draft underestimates average trait value by about 1.6–1.7× on random legal squads. Much of the error is common to all trait holders. Counter placement, defensive traits, grinder fatigue, unequal numbers of games and rest-dependent form remain poorly modelled. | W1 measures errors on drafted squads and against both automatic and board-optimising captains. [Captaincy](../reports/captaincy-2026-12-12.md) found close reserve choices unresolved. No unconditional boost or forced picks. |
| [Difficulty calibration](../reports/difficulty-balance-2026-12-12.md) and [simulation audit](../reports/simulation-audit-2026-12-25.md) | W2 owns rare-event uncertainty, especially both Masters near the lower edge. Keep the Swiss Normal correction. Swiss uses nearest scores with backtracking after the opening split. Changing to a Dutch system is outside scope. Round robin uses the circle schedule. |
| Older colours, long runs after rotation, unequal first-board fatigue and occasionally unused reserves | W2 preserves the historical colour paths for policies 1 and 2. Test the last-played-order projection under 3. Individual imbalance can remain. The previous five-round planner gained about 0.06 MP for 5–25× search cost. Require a measured, affordable improvement. October [fixed-roster experiments](../reports/simulation-balance-2026-10-29.md) used earlier rules and fields. Do not use them as present-day calibration. |
| Mobile comparison is still single-column. Long team names once broke archived matches. First-save races, focus and disclosure states can regress. | W3 owns density, scrolling, accessible controls, readable alternatives and all screen checks. W5 owns write coordination. Keep the long-name fixture and wait for actual persistence in browser checks. |
| [History review](../reports/history-audit-2026-12-25.md) and [data audit](../reports/data-audit-2026-12-25.md) | W4 owns all outstanding sources listed below. W2 checks roster consequences. Retain selective estimates, the 1944 affiliation gap, sparse pre-1927 limitations, incomplete early activity and women's coverage. New snapshots and guessed affiliations are outside scope. W3 keeps neutral fallback flags and labels for TPE, ENG, SCO and WLS. |
| Large active saves, quota pressure, compressed backup fallback, offline update failures and repeated work on render | W5 measures and tests recovery. W3 owns layout costs. The app currently calls `save()` on every main render, serialising even when the write queue avoids a physical write. No silent format conversion. |
| [Ranked audit](../reports/leaderboard-audit-2026-12-25.md) and [current design](leaderboard.md) | W5 checks lost replies, retries, duplicates, stale identities and server replay. A policy-2 ticket already cannot resume as ranked. Do not repeat that loss silently. Deterministic offline play permits trying alternatives. Seed shopping across accounts, moderation, retention, deletion, abuse decisions, the 100-board history listing limit and per-request rate limiting costs remain documented constraints. No new anti-cheat protocol or service. |
| The leaderboard has no live deployment. Local CPU still exceeds the free budget recorded in the project. | W5 reports local results only. Leave Workers Paid, D1, OAuth, secrets, production configuration, `LEADERBOARD_API_URL` and launch decisions in the [owner checklist](leaderboard-deployment-checklist.md). No public launch in this pass. |

## Shared baseline

The original difficulty and drafting scripts ran unchanged on Node 26.7.0. All counts below use main's rules. The machine-readable [baseline](../reports/refinement-baseline-2026-12-27.json) and [confirmation](../reports/refinement-confirmation-2026-12-27.json) come from `compare-balance.mjs --record`. The raw reports, module hashes, paired rows, probes, timings, screenshots and capture recipe live in `/home/amicablepigeon/Projects/firstmate/data/captain-files/eleven-refinement/before/` (called `BEFORE` below). Keep that directory immutable. Store candidate results separately.

### Difficulty

Each set uses 10,000 seeded Quick Draft squads with no rerolls. Rank by the mean `draftValue` of all five before play, with ties by index. Play the top 1,000 in draft-index order and separately the first 200 ordinary squads in every field. A row below gives two perfect counts out of 1,000, a pooled rate out of 2,000 with Wilson 95% interval, and mean wins on each set. The 14,400 tournaments reproduce the published counts.

| Format | Difficulty | Perfect 0 / 20000 | Pooled [95%], % | Exceptional wins | Ordinary wins | Required % |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Swiss | Normal | 58 / 59 | 5.85 [4.90, 6.97] | 8.652 / 8.677 | 7.855 / 7.835 | 5–10 |
| Swiss | Master | 11 / 13 | 1.20 [0.81, 1.78] | 7.604 / 7.626 | 6.785 / 6.715 | 1–3 |
| Swiss | Grandmaster | 4 / 1 | 0.25 [0.11, 0.58] | 6.761 / 6.808 | 5.935 / 5.940 | 0–0.5 |
| Round robin | Normal | 54 / 62 | 5.80 [4.86, 6.91] | 8.547 / 8.578 | 7.605 / 7.425 | 5–10 |
| Round robin | Master | 11 / 10 | 1.05 [0.69, 1.60] | 7.346 / 7.386 | 6.065 / 6.050 | 1–3 |
| Round robin | Grandmaster | 2 / 2 | 0.20 [0.08, 0.51] | 5.780 / 5.874 | 4.550 / 4.635 | 0–0.5 |

All point estimates pass. Every pooled interval crosses at least one band edge. A passing count gives limited evidence about the underlying probability.

### Draft decisions

`rating` takes the first highest eligible **game** rating. `profile` uses Quick Draft's squad estimate. `coverage` favours added coverage among close alternatives. Each strategy follows its own legal offers over five picks. The same per-slot seeds can yield different offers after an earlier pick changes eligibility. Every squad uses the same reserve planner and 24-order board search in all six fields. This is the existing draft audit's captain. Quick Sim alone does less board-order optimisation.

The supplementary audit adds an independent **source-only** strategy using `rawRating`. It replays the original Profile offer path to count sacrifices, follows its own source picks to determine outcomes, and reuses a rating result only for identical assigned squads. Ties cost zero. This diagnostic never replaces the game-rating benchmark.

| Measure | Offset 0 | Offset 4096 |
| --- | ---: | ---: |
| Profile below highest game rating | 67/1,280 (5.23%) | 69/1,280 (5.39%) |
| Profile below highest source rating | 111/1,280 (8.67%) | 126/1,280 (9.84%) |
| Profile squads different from game rating | 71/256 | 78/256 |
| Source vs game rating squads different | 38/256 | 49/256 |
| Profile minus game rating, MP [95%] | +0.023 [−0.039, +0.086] | −0.014 [−0.082, +0.054] |
| Coverage minus game rating, MP [95%] | +0.040 [−0.011, +0.092] | −0.014 [−0.075, +0.048] |
| Profile minus source rating, MP [95%] | +0.111 [+0.038, +0.184] | +0.104 [+0.011, +0.196] |

Profile picks a joint or outright game leader 94.69% of the time. Across 512 seeds it gains **+0.0046 MP [−0.0415, +0.0506]** over game rating and **+0.1074 [+0.0487, +0.1662]** over source rating. All 41 and 51 different first-ranked IDs on Profile offers came from mixed-year Legends. The source comparison includes the advantage of era balancing. It cannot establish a specialist advantage.

The unchanged comparator exits 1 on both sets. Profile's lower-rated share and the leading policy's paired gain fail twice. Coverage narrowly leads Profile on confirmation (−0.01367 vs −0.01432 MP) and also fails the worst-field check at −0.17578 in Swiss Master. Profile's own worst field is −0.08594. Never hide this by rounding the two means into a tie.

### Opposition

The SQL catalogue has 3,101 historical country top fives and 281 draft offers (273 country lists plus eight Legends). The supplementary audit checked 200 ordinary tournament seeds per field per set, 72,000 opponent registrations including repeats. Every registration had five distinct people, no repeated person across opponents in a field, period federation and national source membership, legal federation counts and non-increasing game ratings including the reserve. Historical teams retained the source year and top five. The fantasy squad is intentionally independent.

| Format | Difficulty | Mean of first four, 0 / 20000 | Mean fifth | Historical teams below draft cutoff per set |
| --- | --- | ---: | ---: | ---: |
| Swiss | Normal | 2631.94 / 2632.42 | 2568.33 / 2568.69 | 6,723 / 6,731 of 9,800 |
| Swiss | Master | 2693.78 / 2693.78 | 2632.12 / 2632.12 | 5,000 of 9,800 each |
| Swiss | Grandmaster | 2724.26 / 2724.26 | 2683.12 / 2683.12 | All-time, 14 B teams per field |
| Round robin | Normal | 2711.37 / 2712.00 | 2654.84 / 2655.57 | 800 / 812 of 2,200 |
| Round robin | Master | 2753.61 / 2753.61 | 2690.09 / 2690.09 | 400 of 2,200 each |
| Round robin | Grandmaster | 2787.34 / 2787.34 | 2761.18 / 2761.18 | All-time, three B teams per field |

Normal produced 200 distinct fields per set in each format. Master and Grandmaster each produced one per format. The 2700 source threshold applies only to draftable country lists. These are registration figures. W2 still needs to measure who actually plays.

### Save and performance measurements

`node scripts/benchmark-refinement.mjs` on Node 26.7.0, one warm-up and five measured passes per guard field, one-minute load 3.23→3.05. Catalogue configuration resets planning and field caches outside the timed sections. The JIT stays warm. Each format has 15 timings and three distinct games. Use the raw `engine.json` samples, hashes and ticket seeds to repeat. Values in ms are medians.

| Format | Completed JSON characters | UTF-8 bytes | Boards | Quick Sim wall / process CPU | Ranked replay wall / CPU | Stringify / parse / restore wall |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Swiss | 2,296,564–2,408,330 | 2,305,326–2,416,620 | 1,100 | 70.04 / 91.63 | 54.58 / 70.37 | 6.06 / 5.05 / 52.53 |
| Round robin | 619,996–627,269 | 621,788–629,186 | 264 | 18.22 / 24.08 | 14.40 / 16.74 | 1.31 / 1.29 / 12.09 |

Whole board objects, measured individually as JSON, average 2,040 / 2,242 UTF-16 code units and contribute 94.7% / 95.0% of the save. The earlier rough 1,100-character estimate understates a full board. Independent reports are 149,170–161,025 / 113,915–117,223 characters. Retain the distinction between a resumable game and a report.

`npm run audit:ranked -- "$OUT/workerd.json"` runs nine local Swiss replays at 1729, 7411 and 90210. At load 3.05→2.89, median process CPU was 130 ms (100–290), V8 active 60.79 ms and wall 63.75 ms. Median process CPU by difficulty was 280 / 100 / 110 ms. CPU can exceed wall time across threads. These are local diagnostics. Repeat alternating runs under comparable load before claiming a speedup.

### Browser baseline

One headless Chromium 155 instance, seed 20261225, USA 1972 offer, Classic Normal Swiss. `BEFORE/selection.json` freezes the offer and squad. `BEFORE/capture.mjs` uses `chrome-devtools-axi` against a local preview. It captured full pages and initial dialog viewports at 320×640, 390×844, 820×1180 and 1440×1000 in light and dark. Each combination has draft, comparison, round-five squad and standings, match sheet, round-six reveal after two boards, final results and result card. No horizontal document overflow in 64 captures. These measurements do not establish that every control is reachable.

| Width | Draft page | Comparison content | Squad page | Match sheet content | Standings page | Results page |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 320 | 2,407 | 4,196 | 5,594 | 9,048 | 5,783 | 7,181 |
| 390 | 2,206 | 3,688 | 5,193 | 7,803 | 4,757 | 6,629 |
| 820 | 1,833 | 1,935 | 3,772 | 4,734 | 4,817 | 4,579 |
| 1440 | 1,331 | 1,056 | 2,553 | 4,589 | 3,690 | 3,240 |

Heights are CSS pixels. The 320px match sheet has a 610px viewport. A user can scroll through nearly fifteen viewport heights to read it. Record the distance to the primary action as well as total height.

| Screen | Active characters | Render + layout | Through save flush | Changed write | Unchanged write |
| --- | ---: | ---: | ---: | ---: | ---: |
| Offer | 1,371 | 6.50 | 8.45 | 0.30 | 0.20 |
| Round five | 1,084,363 | 10.20 | 20.05 | 6.30 | 1.20 |
| Results | 2,290,557 | 17.20 | 31.85 | 13.90 | 2.60 |

Medians in ms, ten samples after three warm-ups per size/theme, 80 per row. Render includes synchronous `render()` and forced layout. The next column is cumulative through `ui.saveStore.flush()`, including any scheduling delay. Separate writes use `createSaveStore` with Web Locks on a disposable key, alternating the same JSON with and without trailing whitespace and repeating each value. No disk durability or paint time is inferred.

## Reproduction and acceptance

The [measurement commands](../README.md#refinement-measurements) describe the three read-only tools. Verify the original probe SHA256 `1e1c0b25b2d65f74e4ed0ecf7305a8fbdfc682c02733f38d761f8a44db0dd462` before comparing. Use the same runtime and hardware for a comparison. Check `/proc/meminfo` before each heavy step. Wait for at least 4 GiB available, run only one heavy job at once, use fewer threads if necessary and keep browsers headless, one instance at a time. Reuse matching suite results in `/home/amicablepigeon/Projects/firstmate/data/test-baselines/11-0-0/<sha>.md` and record fresh results by exact commit. Never substitute an earlier commit's result for a changed test or runtime.

| Audit | Development / independent confirmation | Fixed streams |
| --- | --- | --- |
| Difficulty | offsets 0 / 20000 | Draft `(0x44524146 + (offset + index) * 997) >>> 0`. Tournament `(0x544f5552 + (offset + trial) * 1009) >>> 0`. |
| Draft | offsets 0 / 4096, 256 seeds each | Draft `(0x1bfda550 + (offset + i + 1) * 997) >>> 0`, separate slot streams. Same tournament formula. |
| Extra check if tuning uses published results | Predeclare a fresh pair before trying candidates, difficulty 40000 and draft 8192 | Same counts and methods. Report separately. Never replace either published set. |

Use small pilots or development seeds for design. To reproduce main without the saved reports, run the two original audits in a clean archive of the foundation and use their raw outputs as the main inputs. Freeze the candidate before confirmation. Both published sets have been seen before. Do not select variants on their confirmation scores. Retain negative results and run any extra check against both main and candidate. Set `BEFORE` to the path above, `OUT` to a fresh absolute directory and `WORKERS` to the available thread count (six here, at most eight for the draft audit). Run from the candidate root.

```bash
# Use set=baseline d=0 s=0, then set=confirmation d=20000 s=4096
node scripts/audit-difficulties.mjs --pool 10000 --runs 1000 --overall 200 --workers "$WORKERS" \
  --offset "$d" --output "$OUT/difficulty-$d.json"
node scripts/audit-drafts.mjs --runs 256 --workers "$WORKERS" --offset "$s" --output "$OUT/drafts-$s.json"
node scripts/audit-refinement.mjs --difficulty "$OUT/difficulty-$d.json" --drafts "$OUT/drafts-$s.json" \
  > "$OUT/supplement-$d.json"
node scripts/compare-balance.mjs --baseline "reports/refinement-$set-2026-12-27.json" \
  --difficulty "$OUT/difficulty-$d.json" --drafts "$OUT/drafts-$s.json" \
  --main-difficulty "$BEFORE/difficulty-$d.json" --main-drafts "$BEFORE/drafts-$s.json" \
  --output "$OUT/comparison-$set.json"
```

- Keep the sample sizes, seeds, fixed rosters, captain, cohort ranking, original scripts and `ACCEPTANCE` unchanged. A FAIL exits 1, including on main. Capture the exit status, explain every failed or warning row and retain the full comparison. Never treat an unexplained failure as a pass.
- Require pooled exceptional rates inside the specified bands for **each** format and difficulty. Publish individual counts and intervals, ordinary wins within ±0.35 of main on both sets and strictly declining mean wins from Normal to Grandmaster in each cohort on both. Report uncertainty even when rates pass.
- Check identical seeds, assignments and unchanged tournament counts. If the draft or `draftValue` changes, the exceptional cohort may change. The comparator pairs by tournament seed. Equal indices alone do not establish equal squads. Disclose cohort churn and rerun a separate fixed-main-squad comparison to isolate any simulation effect. Keep the original cohort test too.
- Keep the draft rows at 6–35% strictly lower picks, ≥+0.05 MP over rating with a positive lower bound, worst field ≥−0.15 and gain ≤+0.60. Keep Profile, Coverage and the comparator's winning policy separate. For a new draft decision rule also require a positive pooled paired gain over main Profile with the 95% interval above zero and no loss on either set. Average the six fields within each seed first, then use `meanCI` on 512 paired differences. Never count six correlated observations as six independent drafts.
- To isolate drafting, run `node scripts/audit-drafts.mjs --candidate /absolute/candidate/dist` on a clean copy of main or the foundation, with each draft offset and the same counts. The candidate supplies picks only. Use `pairedVsProfile`, then separately test the complete candidate on its own tree. Run exploratory variants outside the official comparison. If evidence is inconclusive, retain main's decisions and publish the negative result.

## Version and preservation rules

`dist/engine-rules.js` assembles `career-traits-7/squad-profiles-4/olympiad-9/competitive-draft-2/era-balanced-1`. The catalogue release is `92effab596514e112d7e27b169b0e3b18d99d8aa22d6baca08cc2c78182f97be`. Main uses `historical-fields-3`, `RANKED_VERSION=1`, `SAVE_VERSION=4` and `HISTORY_VERSION=1`. Browser key suffixes for Best runs and Career are v2. They are separate from these schema numbers.

**Approval before integration.** A change that retires any save, changes a ranked identity or requires a storage-format decision belongs in a separate proposal and isolated commit at the tip. Report it to firstmate with the exact diff, measured benefit, affected phases, old and new identities, compatibility path, rejected counts and rollback. Identify the last safe commit. Wait for explicit approval before integration. Without it, integrate the safe prefix only. Keep approved and unapproved effects separable. No version bump, migration, fixture replacement or rollout is approved by this plan.

| If seeded behaviour changes | Required version and owner for the proposal |
| --- | --- |
| Offer stream, ranking, Quick Draft or decision estimate | W1 proposes `DRAFT_RULESET` → `competitive-draft-3`. Even a draft-only bump changes ranked identity. |
| Trait effects, rolls, fixed ability assignments or cap | W1 proposes `TRAIT_RULESET` → `career-traits-8`. W4 supplies evidence for any individual correction. Recheck fixed presets across editions. |
| Style, stamina, form, fatigue, consistency or profile rules | W1 proposes `PROFILE_RULESET` → `squad-profiles-5`. A shared outlook used by the planner also needs simulation review. |
| Steering, board arithmetic, fixtures, colours, pairings, shared planning, scoring or simulation | W1/W2 propose `SIMULATION_RULESET` → `olympiad-10`. Historical field selection or fully policy-scoped opponent decisions can use `historical-fields-4` instead if every earlier registered path stays exact. Never change policy 3 in place. |
| Source observations, identities, federation or national/Legends selection | W4 checks `server/catalog-source.mjs` and `server/catalog-seed.mjs`. Input bytes and embedded crosswalk/Legends data drive the release. Advance `CATALOGUE_FORMAT` for a changed selection algorithm. W2 owns field rules. Era mapping stays fixed at `era-balanced-1`. A mapping change would affect `RATING_RULESET` and the catalogue release. |
| Ranked actions or wire interpretation | W5 proposes `RANKED_VERSION` → 2 only if necessary. Leave the 128-action protocol, limits and board keys intact in this pass. |
| Save or independent report shape | No planned change. A proposal needs readers for old data, backup, import/export, version, key and rollback tests. Never hide a schema change in a performance patch. |
| UI, source commentary, biography, wording or output-equivalent speedup | No identity change. Check the guard and replay reference unchanged. Trait labels or descriptions may affect report digests and IDs. A mismatch requires investigation and escalation, never a cosmetic rebaseline. |

1. Keep `node scripts/ruleset-guard.mjs` and `node scripts/ranked-replay-reference.mjs` green. Compare unoptimised and optimised code before merging any authorised behaviour change. For approved identity changes, er-07 records one bump per affected constant, retains retired transcripts, creates the new guard with `--write` and generates a new replay reference from the approved **unoptimised** implementation. Never legitimise changed results with an unchanged identity.
2. Run `node scripts/verify-refinement-saves.mjs --check "$BEFORE/probe.json.gz"`. Also use `node scripts/audit-carry-forward.mjs --check "$BEFORE/probe.json.gz" --output "$OUT/carry.json"` for reasons. The latter tries a hypothetical upgrade list and short-circuits matching identities. Only the former exercises actual restore and replay. Do not recapture to fix failures. Keep the older release, policy-2 and legacy-daily fixtures and their rejection/report checks. Compare bytes within the same V8 line, with the existing roundoff allowance for non-integers across V8 lines. Keep integral state, IDs and board order exact.
3. After approval for a changed rules/catalogue pair, list the prior released pair and affected active phases in `SAVE_UPGRADES`, including documented approval for any loss. Carry unranked drafts and tournaments only through full validation and, for played rounds, replay with their recorded policy, seed and played lineups. Keep the original backup before replacing anything. Never relabel a completed or ranked save. Preserve completed reports under their recorded identity, earlier keys, portable imports, career records, Best runs and existing backups.
4. `boardKey` uses difficulty, catalogue, rules, opponent policy and replay version. Both formats share the board, with format bound in the ticket. Old records stay browsable without rescoring or deletion. The server rejects stale submissions with `409 version_changed`. Outstanding tickets cannot migrate to a new ranked identity. Test stale, offline and retry paths and document the pending-run drain before any future rollout. No real account operations here.

**Recorded observation for W5.** At ranked registration and in the frozen round-3 ranked save, the independent `replayTournament` reconstruction can insert `loads` and `streaks` keys in a different order. Registration uses draft order for tournament maps. Reconstruction starts with sorted starters. Round preparation copies the tournament maps into the user's team, and the order persists. Simulation, planner keys, validation, reports and presentation read values by ID or by ordered lineup. Validation counts keys and compares by key. The independently reconstructed maps never supply the saved or displayed order. Browser writes, portable exports and raw save comparisons **do** observe insertion order through JSON. The server also serialises actions in order. Keep those outputs strict.

Only in the new verifier, at all rounds, compare the two maps on the reconstructed tournament and on its `YOU` team by key and exact deep value. Align those reconstructed keys only after equality is established. Enforce byte equality for the original restored save under the same identity and for ranked actions, including on different V8 lines. Check the complete ranked replay separately. Never sort a live map, change array order, alter an old fixture or relax an existing test. On main all 80 saves restore unchanged, including the unfinished ticket. W5 must retain both regression cases.

## Worker contracts

Each worker supplies focused commits with tests and a new dated report under `reports/`. Include the parent and tested SHAs, commands, seeds, hashes where applicable, sample counts, failures, dropped ideas and remaining concerns. Run `npm run check` and the relevant suites on the exact change. Directly affected browser flows need desktop and mobile checks. Preserve the public module APIs, offer assignments and saved shape. Keep proposed breaking changes separate as described above.

### W1 · er-02 · Drafting and strategic depth · Large

- Measure decisions by slot, eligible gap, ties, projected role and condition coverage on actual drafts. Separate the effect of source-to-game mapping from the contribution of trait, style, stamina, consistency, form, counters, condition pull and squad fit. Retain the inclusive source cutoff and all five candidates, including disabled duplicates.
- Evaluate the nine-game rotation assumption, decaying starting form, 2720 reference mix, half-placement weight and steered distribution against realised starts, recovery and opposing styles. Use matched substitutions at a fixed offer with the remaining draft stream held constant. Record estimation error in the same units as the estimate and paired MP separately. Never use a future result, actual hidden opponent or daily swing as a predictor.
- Compare promising revisions to existing estimates and recommendation inputs on both sets with the tests above, including specialist wins and cases where the higher-rated player should stay first. Keep actual effects symmetric, conditional and capped. No universal uplift, manufactured variance, rerolls, rating penalty or quota. Send required resolver or identity changes through approval. Report a negative result if accuracy or outcomes do not improve.
- Add deterministic cases to `tests/squad-strategy.test.mjs` and `tests/audit-drafts.test.mjs` for close offers, a counter or overlapping specialist, fatigue-sensitive reserve and clear rating lead. Preserve Spain 2020, Czech Republic 2014 and Yugoslavia 1956. Extend `traits` and `player-profile` coverage for changed calculations, including both sides, swing integration and bounds. Verify Quick Draft, Quick Sim and Classic share assignments and order. With W3 verify no rating-derived rank, estimate or hidden markup in Expert.

### W2 · er-03 · Opposition and tournament balance · Large

- Independently reconstruct expected registration from SQL, including source ordering and eligibility. Compare every selected ID, top-four total before rounding, fifth player, tie, federation limit, duplicate person and reserve. Check transfers, Russia versus USSR, country-only membership and all-time best observed editions with the latest-year tie rule. Send suspected source errors to W4.
- Normal samples with doubling scales 30 Swiss and 22 round robin, one federation each. Master takes the strongest non-overlapping editions, up to two per federation in Swiss and one in round robin. Grandmaster takes the strongest complete A/B rosters by unrounded total. Retain these distinctions and the independent field stream.
- Trace use of fifth players, board-one fatigue, overworked starters, unnecessary rests, strength lost per substitution, neutral match expectations, colours and repeat pairings. Compare AI and recommendation decisions with legal alternatives under identical inputs. Justify any adjustment with paired outcome and CPU measurements. Keep a proposed order out of neutral projections, preserve the user's exact slot and never peek. W2 owns planner decisions, W1 supplies pure profile and condition inputs. Preserve the 320-point expected-score scale, 28-point White edge and probability-preserving draws. Check the actual 2/1/0 scores, full Sonneborn–Berger, board points and immutable seeding tiebreak against an independent calculation.
- Test both formats and all difficulties on both seed sets. Add cases in `tests/difficulties.test.mjs`, `tests/difficulty-audit.test.mjs` and dedicated fixture/planner tests. Require eleven rounds, 50/12 teams, two Whites per side, no rematches or byes, round-robin completeness, stable seeding and tiebreaks, exact forecast arithmetic, cumulative loads, legal rests and historical-policy replay. Moving a board or reserve must leave the fixture, conditions, unrelated results and daily player rolls fixed. Run `FULL_TEST=1 node --test tests/engine.test.mjs` and report all balance rows.

### W3 · er-04 · UI and player experience · Large

- Compare the eight before views and the full screen inventory below. Shorten the route from an offer to a decision and from the match sheet to a board or reserve choice. Prioritise comparisons, readiness versus strength, specialist placement, reported score, standings context, reveal progress and final result. Measure heights, scroll distance to primary actions and interactions saved. Keep all five offered players visible, the separate reserve, probability labels and full modifier arithmetic reachable.
- Retain paper, ink, binding, graph paper, existing fonts, control order, phone two-column offers, native selects and disclosures. Avoid repeated prose and extra panels. Use existing output from W1/W2. Coordinate text with W4 and expensive repeated rendering with W5. Retain keyboard focus, reduced motion, touch targets, contrast, visible labels and accessible names.
- Add markup and interaction regressions in `tests/draft-markup.test.mjs`, `tests/match-reveal.test.mjs`, `tests/result-card.test.mjs` or focused new files. Extend browser coverage for the Expert DOM and accessible tree, all five choices, disclosures, slot changes, no preview mutation, reveal pause/skip, no premature standings, restored focus and long names. Record before/after dimensions and matching screenshots for every width and theme. No simulation, storage or report changes.

### W4 · er-05 · History and writing · Large

- Build a citation ledger covering the 116 fixed profiles and biographies, including descriptions, achievements, dates, peaks, style justifications, the 93 documented Olympiad histories and notable game references. Record the exact source, passage or page, edition/date, conflict, access limits and disposition for each disputed fact. Prefer primary records, interviews, contemporary reporting and reliable historical scholarship. Distinguish a source's evidence from a game interpretation.
- Start with Li Chao (`fide:8604436`). The cited Kevin Goh interview identifies an opponent, without establishing an attacking style. Look for evidence of a recurring characteristic. Keep the existing caveat and assignment if unsupported. Never infer style from the 2750 coverage rule or one result. A proposed reassignment needs W1's preset analysis, a source and explicit identity approval.
- Revisit Jakovenko's conflicting 19/28/29 June dates, Reshevsky's absent date, Spassky's January 1971 list status and Nakamura's print-only page. Check Blübaum's profile against independent event/federation records. Record archival access for Shirov, Timman, Nimzowitsch, Gelfand, Morozevich, Réti, Reshevsky, Shankland and Negi. Retain the sourced fixes for Smirin, Boleslavsky, Avrukh, Vachier-Lagrave and Janowski unless stronger evidence warrants correction.
- Review the ten unresolved namesake groups in `data/identity-audit.json` and the Perry/Hesketh, Thamtavatvorn/Pitirotjirathon, Allam/Damaj and Yaaqoub/Ishak ID ambiguities. Preserve uncertain splits, dated affiliations, archival gaps and observed editions. No invented missing dates, title claims or career peaks.
- Refine repetitive, unapproved historical and interface prose in the central records. Provide sourced before/after examples. Protect approved text. Split factual writing from any proposed identity-bearing change. Add tests for corrected facts, disputed boundaries and record consistency to `tests/data-integrity.test.mjs`, `tests/player-biography.test.mjs` and `tests/player-records.test.mjs`. Run trait, historical, catalogue, all-time and Legends coverage. Check unchanged guard and report identity.

### W5 · er-06 · Reliability, performance and leaderboard · Large

- Profile CPU, allocations, SQL catalogue setup, repeated forecasts and render-triggered storage. Compare alternating main/candidate runs of the benchmark, local workerd and browser recipe. Show medians, tails, load, counts, active JSON characters and encoded bytes separately. Optimise only demonstrated costs without changing floating-point operation order, seeded data, output bytes or validation coverage. Investigate duplicated board metadata and repeated serialisation before proposing any new encoding.
- Exercise full/unavailable storage, numbered and compressed backups, recovery after failed backups, concurrent tabs, locks and conflicts, portable preview/merge, malformed imports, browser reloads and offline cohorts. Unchanged renders must not rewrite storage. Changed games must save even when an existing state object was mutated. Retain hash verification, subpath isolation, explicit offline activation and visible recovery.
- Audit local ranked issue, validation, server replay, stale identities, retired board reads, exact ties, account isolation, duplicate or interrupted publication, lost-response recovery, paused starts, offline finish/reconnect, timeout and rate-limit copy. Preserve the distinction between retryable malformed input and terminal illegal play. Keep server-derived scores, action caps and account-bound decisions. No production requests.
- Add regression tests in `tests/browser-saves.test.mjs`, `tests/storage-quota.test.mjs`, `tests/portable-save.test.mjs`, `tests/offline.test.mjs` and `tests/leaderboard*.test.mjs` as appropriate. Test byte identity, registration and round-three maps, cold/warm caches, input immutability, equivalent replay and offline retries. Run the guard, reference, frozen saves, ranked suites, `npm run test:leaderboard:worker` and `npm run audit:ranked`. Preserve the independent reference. A faster shortcut that changes a single decision fails.

## File ownership and dependencies

**All five may start immediately from the coordinator head. No worker needs another branch to start.** Schedule heavy measurements in separate windows as memory permits. W1 and W2 work against the current resolver contracts. W3 and W5 work on opposite sides of `render()`. W4 changes historical facts and wording only. Keep runtime exports, data fields, action names, selectors used by automation and argument order stable. If a change truly needs another owner's file, send the owner the exact requirement via firstmate. Only that edit waits for the owner's commit.

The first ownership table lists all existing files that workers may restructure. Names without a directory in the runtime column are under `dist/`. Owners can add focused modules, reports and new tests in their own area. No one edits another worker's tests. Shared exceptions follow below. No changes to past reports, supplied fixtures, CI limits, hosting identity, migrations or build configuration.

| Owner and start | Runtime files they may restructure | Other existing files they may restructure |
| --- | --- | --- |
| W1 er-02, now | `engine-draft.js`, `squad-strategy.js`, `traits.js`, `player-profile.js` | `tests/{squad-strategy,audit-drafts,traits,player-profile}.test.mjs` |
| W2 er-03, now | `engine-planning.js`, `engine-fixtures.js`, `engine-tournament.js`, `tournament-difficulties.js`, `tournament-formats.js` | `tests/{difficulties,difficulty-audit,balance-audit,captaincy}.test.mjs`. Use separate scripts for alternatives. |
| W3 er-04, now | `index.html`, `styles.css`, `run-comparison.css`, `app-{draft,tournament,planning,reports,reveal,result-card,run-history,run-comparison,catalogue,player-explorer,guides,replay,theme}.js`, `result-card.js`, `run-comparison.js`. Presentation only. | `tests/{draft-markup,match-reveal,result-card,tournament-story,run-comparison}.test.mjs` and `scripts/browser-{difficulties,improvements,player-records,replay,reveal,run-comparison}-qa.mjs` |
| W4 er-05, now | `trait-data.js`, `player-bios-data.js`, `player-biography.js`, `player-records.js`, `player-explorer.js`. Only records, factual rendering and source handling. | `data/{README,traits}.md` and `tests/{data-integrity,player-biography,player-records,historical,legends,all-time,catalog}.test.mjs`. Source corrections to `data/*.json` must be targeted, cited and isolated if identity-bearing. |
| W5 er-06, now | `engine-match.js`, `engine-catalogue.js` and `engine-save.js` for outcome-preserving work only. `app-{storage,offline,leaderboard}.js`, `browser-saves.js`, `portable-save.js`, `sw.js`, `ranked-run.js`, `ranked-protocol.js`, `leaderboard-client.js` | `server/leaderboard*.mjs`, `backend/leaderboard/*.mjs`, `scripts/{test-leaderboard-worker,offline-worker,browser-leaderboard-qa,browser-offline-qa}.mjs`, `docs/leaderboard*.md` and `tests/{leaderboard*,ranked-*,browser-saves,storage-quota,portable-save,offline,offline-controls}.test.mjs` |
| er-07, after workers | Integrates the approved commits. No broad restructuring. Owns any necessary approved `engine-rules.js` change, save upgrade entry and cross-module adapter. | Final plan, README reconciliation, integration report, guard and characterization regeneration. No hand edits to generated observations. |

| Shared file or area | Single owner | Allowed changes |
| --- | --- | --- |
| `dist/content.js` | W4 | W4 alone may refine existing unapproved wording. Other workers append unique keys only within their screens, W1 strategy, W2 difficulty, W3 draft/planning/reveal/reports, W5 storage/offline/leaderboard. No regrouping. Route removals to er-07 after merges. |
| `dist/trait-data.js` and `data/traits.md` | W4 | W1 sends any required numerical description correction for the same approved patch. W4 supplies evidence for fixed IDs. No independent assignment or mechanical edit by W4. |
| `dist/app-{actions,events,markup,state,ui}.js` | W3 | Targeted presentation edits by W3 only, no reorganisation. Other workers may request additive handlers or helpers. W5 changes repeated serialisation in `app-storage.js` and sends render-boundary requests to W3. |
| `dist/engine.js`, `dist/engine-rules.js` | er-07 | Additive exports only, plus separately approved version and upgrade changes. W2 requests W5 validation changes for approved planner proposals. No W5 planner refactor. |
| `scripts/browser-assets.mjs` | W5 | Append a needed local asset with release assertions. No list rewrite. |
| `tests/engine.test.mjs`, `scripts/browser-qa.mjs` | W2 and W3 respectively | Add cases only. Others use new dedicated files. W3 requests leaderboard/offline selector cases from W5. |
| `README.md`, `package.json`, `tests/refactor-fixtures.json` | er-07 | Additive command documentation or scripts only during parallel work. Regenerate observations only for reviewed changes. If a worker needs generated observations to keep tests working, isolate that mechanical diff and report it. Only er-07 reconciles factual corrections to `AGENTS.md`. |
| `tests/fixtures/`, `tests/{replay-probe,save-carry-forward,save-compatibility,refinement-audit}.test.mjs`, existing audit scripts, `scripts/compare-balance.mjs` and coordinator tools | er-07 | Frozen controls. Add tests in separate files. Approved identities follow the guard procedure, never replace old save inputs. Reports are append-only by new filename. |

For a measured hot path in `engine-planning.js`, W5 hands the profile and proposed equivalence test to W2. Only W2 edits that file. For a public estimate change, W1 adds fields without removing old ones and supplies examples to W3. W3 can start layout work against existing data. These handoffs avoid a speculative branch dependency. Integrate W5 first to verify equivalence against main, followed by W2, W1, W4 and W3. Recheck combined W1/W2 effects and W4/W3 text and markup. Merge only the compatible tip or an explicitly approved replacement.

## Integration verification plan for er-07

1. **Review inputs.** Check branch ancestry, diffs, ownership, citations, unapproved changes and each report. Compare with the pinned main even if upstream has moved. Account separately for upstream changes. Preserve every worker's evidence. Run `git diff --check`. Inspect generated differences individually, including changed markup hashes from `tests/refactor-scenarios.mjs`. Retain all original assertions and independent references.
2. **Automated coverage.** Use Node 22 as in CI and the measurement runtime for replay comparisons. Run `npm run check`, `npm test` and `npm run test:full`. When memory is tight, use `node --test --test-concurrency=1 tests/*.test.mjs` and its `FULL_TEST=1` equivalent. Run `npm --prefix backend ci` and `npm run test:leaderboard:worker` locally. Record pass, skip and failure counts and reasons. Diagnose timeouts, races and every regression.
3. **Preservation and replay.** Check the guard, replay reference and both probe commands above. Verify all 72 draft/round probes plus eight named saves, including manual swaps, played lineups, completed reports and the ranked ticket. Test warm/cold replay, cross-V8 roundoff, tampering rejection, archived boards, portable transfer, stale tabs, backups, quotas, offline reconnect and duplicate submissions. Run `node scripts/benchmark-refinement.mjs`, local `npm run audit:ranked` and the browser recipe on main and candidate in alternation.
4. **Balance.** Run the full reproduction matrix above on both seed sets and formats, with comparisons against raw main. Add the W1 isolated comparison and W2 roster, rotation, schedule, fatigue and forecast evidence. Report pooled and individual estimates, intervals, order, ordinary drift, assigned squads and any disagreement. Keep historical fixed-squad diagnostics separate. Forecast sums along adaptive Swiss paths describe the actual path only.
5. **Production outputs, local only.** Run `npm run build:pages`, `npm run build:cloudflare`, `npm run package:cloudflare` and `npm run build` for hosted Sites. Preserve maintained `dist/`, catalogue/API parity, local fonts, portraits and licences. Preview `/11-0-0/` and root, then check headers and nested 404 with `npx wrangler@4 pages dev --cwd cloudflare --port 4176` and `QA_CLOUDFLARE=1`. Follow [GitHub Pages](github-pages.md), [Cloudflare Pages](cloudflare-pages.md) and [CI](../.github/workflows/pages.yml). Test relative resources, no backend requests on static builds, catalogue failure/retry and path-isolated offline updates.
6. **Every screen, every viewport, both themes.** Repeat the eight screenshot combinations above. Check loading/error, new/partial/complete draft, Classic and Expert, rerolls, comparison, disabled duplicate, profiles, matchups, registration, player records and history, archive, field, guides, tournament, match sheet, board order, reserve and alternatives, reports, compact/full standings, reveals through the deciding board, final review, sharing, card, Best runs, comparison, Career, saves/import/recovery, offline and local leaderboard states. Check actual fonts, long names, overflow inside dialogs, focus order and return, screen-reader labels, no colour-only information, contrast and reduced motion. Capture failures and fixes.
7. **Browser automation and play.** Run `scripts/browser-qa.mjs` and all `scripts/browser-*-qa.mjs` per their setup, including improvements, difficulties, replay, reveal, player records, run comparison, offline, leaderboard and Pages. Repeat CI's subpath offline variants with a local test endpoint. Play at least one manual eleven-round tournament per format and cover all three difficulties across full games. Include a manual draft, substitutions, specialist order, recommendations, reveals, mid-round reload after the recorded result, restored offer and mid-tournament lineup, finish, reload and independent Best runs/Career. Compare Quick Draft, Quick Sim and Auto-rotate paths with identical inputs where applicable.
8. **Evidence and handoff.** With a local server running on loopback port 48731, use `node "$BEFORE/capture.mjs" 48731 "$AFTER"` with `AFTER` set to the sibling `after/` directory. Keep the frozen selection. Capture any approved incompatible case separately and explain it. Match screenshots by screen, size, theme and state. Include timing, save size, scroll, balance and replay deltas, sources, limitations and decisions in the integrated report and single reviewed pull request. Inspect GitHub Actions on its exact head, resolve failures and confirm green before recommending merge. Do not merge or deploy.
