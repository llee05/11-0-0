# Captaincy comparison, 12 December 2026

## Method

This is a paired comparison of existing game policies, using ordinary seeded Quick Draft squads without rerolls, selected before any tournament is played. Every policy receives the same complete five-player squad, source editions, trait assignments, immutable starting profiles, initial form, field seed and tournament seed. The same 128 squads enter each of Normal, Master and Grandmaster in Modern Swiss and Early round robin. No coefficients or source data are tuned on this cohort.

The practical effect considered here is at least half a match point per eleven-round tournament on average, with a paired 95% interval excluding zero. This is a descriptive decision threshold, not a claim that every squad, difficulty or format benefits equally. Adaptive Swiss paths must also be assessed through placing and board points. Format/difficulty cells share squads and seeds; they are not 768 independent squads.

- **Quick:** the exact production Quick Sim policy, including the three-round reserve planner and its preservation of selected board slots. The audit verifies equality against `quickSim`.
- **Boards:** use that same reserve planner before each round, then exhaustively compare all 24 permutations of the four active players against the visible planned opponent. Maximise neutral-performance expected match points, retaining the existing lineup on an exact tie. This is an optimised current board arrangement, not a globally optimal tournament policy.
- **Greedy:** compare all 120 four-board/reserve arrangements against the visible opponent for this round alone. It includes current fatigue and form but puts no value on future recovery.
- **Fixed:** retain the original starting four throughout the event, while comparing all 24 board orders each round. This isolates the value and cost of bringing in the reserve when compared with Boards, subject to the resulting tournament paths.

All policies use the unchanged shared trait/style resolver, Elo curve, conditional draw effects, fatigue, form, consistency, opponent reserve planner, fixtures and seeded outcomes. Policies never read future results, future conditions or even the current fixed daily swing when making decisions. Per-player performance and per-board result seeds remain the production ones. A different board arrangement can map the same outcome roll onto different probabilities; single-seed wins and losses are consequently noisy.

Means use a Student-t approximation for 95% intervals. Advantage intervals use within-squad differences, not independent-policy standard errors. Raw score, match-win and placing histograms, p10/median/p90 summaries, and per-trial outcomes are retained in the accompanying JSON. Future Swiss opponents can change after different results; sums of encountered forecast expectations are not treated as unconditional tournament forecasts.

Reproduction:

```bash
node scripts/audit-captaincy.mjs --runs 128 --workers 2 --output /tmp/captaincy.json
```

Draft seed: `(0x44524146 + (offset + index) * 997) >>> 0`.
Tournament seed: `(0x544f5552 + (offset + index) * 1009) >>> 0`.
The committed cohort uses `offset=0`, indices 0–127. The audit snapshots the full relative engine module graph before drafting or creating workers; output includes source hashes, catalogue release, rules fingerprint and assignment hash. It uses an in-memory catalogue, writes no game saves, and does not access the persistent database. Worker counts do not affect results.

## Results

### Before the UI change: existing mechanics

Each row contains 128 paired trials per policy (3,072 complete tournaments overall). Places improve when the number decreases. Intervals are descriptive cell-wise 95% intervals; they are not adjusted for six simultaneous comparisons.

| Format | Difficulty | Quick MP | Boards MP | Paired MP gain [95% CI] | Quick place → Boards place | Paired place change [95% CI] |
| --- | --- | ---: | ---: | --- | --- | --- |
| Swiss | Normal | 17.15 | 18.01 | 0.86 [0.44, 1.28] | 3.01 → 2.19 | -0.82 [-1.48, -0.16] |
| Swiss | Master | 16.11 | 16.61 | 0.50 [0.08, 0.92] | 4.36 → 3.68 | -0.68 [-1.46, 0.10] |
| Swiss | Grandmaster | 14.11 | 14.87 | 0.76 [0.29, 1.22] | 9.63 → 6.91 | -2.73 [-4.29, -1.16] |
| Round robin | Normal | 16.95 | 17.66 | 0.70 [0.46, 0.95] | 2.27 → 1.81 | -0.46 [-0.63, -0.29] |
| Round robin | Master | 14.63 | 15.56 | 0.94 [0.64, 1.24] | 3.37 → 2.68 | -0.69 [-0.96, -0.41] |
| Round robin | Grandmaster | 11.79 | 12.91 | 1.12 [0.81, 1.42] | 5.81 → 4.65 | -1.16 [-1.51, -0.82] |

The board-order policy meets the practical half-point threshold in every cell; every paired match-point interval excludes zero. The equal-weight average across the six cells is **0.81 [0.65, 0.98] match points**. That interval averages within each seed first, retaining the shared-squad dependence across formats and difficulties. Swiss Master’s mean gain sits exactly at the half-point threshold; its place interval includes zero. This is evidence for an average advantage, not a guarantee of an individual result or a precise ranking advantage in every cell.

### Score and placing distributions

All rows use n=128. Raw histograms and confidence intervals for the score/placing means, plus each paired trial, are in [the measurement JSON](captaincy-2026-12-12.json). The artifact also retains the 128 explicit draft states and the post-UI verification sample. Fatigue is the actual played-board Elo penalty, averaged over 44 boards; it is not the 0–100 load.

| Format / difficulty | Policy | MP p10 / median / p90 | Place p10 / median / p90 | Mean BP | Mean fatigue penalty (Elo/board) | Reserve changes/event |
| --- | --- | --- | --- | ---: | ---: | ---: |
| Swiss / Normal | quick | 14 / 17 / 20 | 1 / 2 / 5 | 28.77 | 6.89 | 8.44 |
| Swiss / Normal | boards | 15 / 18 / 21 | 1 / 2 / 4 | 29.64 | 7.16 | 8.27 |
| Swiss / Normal | greedy | 15 / 18 / 21 | 1 / 1 / 5 | 29.74 | 11.61 | 4.90 |
| Swiss / Normal | fixed | 14 / 17 / 20 | 1 / 2 / 7 | 28.56 | 15.87 | 0.00 |
| Swiss / Master | quick | 14 / 16 / 19 | 1 / 3 / 8 | 27.23 | 7.55 | 7.85 |
| Swiss / Master | boards | 13 / 17 / 19 | 1 / 2 / 9 | 27.88 | 7.76 | 7.66 |
| Swiss / Master | greedy | 13 / 17 / 19 | 1 / 2 / 8 | 27.79 | 11.41 | 4.96 |
| Swiss / Master | fixed | 12 / 16 / 19 | 1 / 3 / 13 | 26.83 | 15.87 | 0.00 |
| Swiss / Grandmaster | quick | 11 / 14 / 17 | 2 / 7 / 22 | 25.07 | 7.28 | 8.07 |
| Swiss / Grandmaster | boards | 12 / 15 / 18 | 1 / 5 / 15 | 26.00 | 7.93 | 7.71 |
| Swiss / Grandmaster | greedy | 12 / 15 / 18 | 1 / 4 / 17 | 26.32 | 11.40 | 4.82 |
| Swiss / Grandmaster | fixed | 12 / 14 / 17 | 1 / 7 / 20 | 25.34 | 15.87 | 0.00 |
| Round robin / Normal | quick | 13 / 17 / 20 | 1 / 2 / 4 | 28.57 | 7.45 | 8.09 |
| Round robin / Normal | boards | 15 / 18 / 21 | 1 / 1 / 3 | 29.43 | 7.32 | 8.16 |
| Round robin / Normal | greedy | 14 / 18 / 21 | 1 / 2 / 3 | 29.48 | 11.61 | 4.77 |
| Round robin / Normal | fixed | 13 / 17 / 20 | 1 / 2 / 4 | 28.25 | 15.87 | 0.00 |
| Round robin / Master | quick | 11 / 15 / 18 | 1 / 2 / 7 | 25.53 | 7.85 | 7.59 |
| Round robin / Master | boards | 12 / 16 / 19 | 1 / 2 / 6 | 26.62 | 7.45 | 7.76 |
| Round robin / Master | greedy | 11 / 16 / 20 | 1 / 2 / 6 | 26.71 | 11.32 | 4.86 |
| Round robin / Master | fixed | 10 / 15 / 19 | 1 / 2 / 8 | 25.41 | 15.87 | 0.00 |
| Round robin / Grandmaster | quick | 8 / 12 / 16 | 2 / 5 / 10 | 22.78 | 7.69 | 7.87 |
| Round robin / Grandmaster | boards | 9 / 13 / 17 | 1 / 4 / 9 | 23.82 | 7.87 | 7.68 |
| Round robin / Grandmaster | greedy | 9 / 13 / 17 | 1 / 4 / 9 | 23.93 | 11.53 | 4.76 |
| Round robin / Grandmaster | fixed | 7 / 12 / 16 | 1 / 5 / 11 | 22.65 | 15.87 | 0.00 |

### Reserve decisions and fatigue

| Format | Difficulty | Boards − Fixed MP [95% CI] | Boards − Greedy MP [95% CI] |
| --- | --- | --- | --- |
| Swiss | Normal | 0.89 [0.49, 1.30] | 0.04 [-0.29, 0.37] |
| Swiss | Master | 0.99 [0.54, 1.44] | 0.00 [-0.34, 0.34] |
| Swiss | Grandmaster | 0.59 [0.15, 1.03] | -0.28 [-0.62, 0.06] |
| Round robin | Normal | 1.06 [0.82, 1.30] | 0.04 [-0.14, 0.22] |
| Round robin | Master | 1.09 [0.84, 1.33] | -0.07 [-0.28, 0.14] |
| Round robin | Grandmaster | 1.16 [0.86, 1.47] | 0.02 [-0.21, 0.24] |

With board order optimised in both policies, the shared recovery-aware planner beats leaving the starting four in throughout by 0.59–1.16 match points per event. It reduces the average played-board fatigue penalty from 15.87 Elo to roughly 7–8. Quick Sim already captures much of that benefit. The recovery-aware and current-round-only policies are close: all six Boards-minus-Greedy intervals include zero. This sample does **not** establish that three-round reference planning is better than an exhaustive greedy reserve/order policy. Greedy carries roughly 11–12 fatigue Elo per board but sometimes obtains better immediate matchups.

There are genuine local recovery choices without a universal rest schedule. The deterministic regression case uses ordinary Quick Draft seed 1 and tournament seed 1, before round 9: resting the 47-load player rather than the 6-load reserve costs 0.0691 neutral current-round match points, but the three-round planner prefers that recovery. Rest removes 30 load only after the round. This is a planner trade-off, not proof that the sacrificed expectation pays back on every sampled outcome.

### After the UI change

No simulation, planner or selection coefficient changes are warranted by this evidence. Board ordering, bounded specialist effects and readiness already produce an advantage; raising their strength would add balance and compatibility costs without addressing the main UI gap. Quick Sim, Quick Draft and opposing teams retain their existing policies.

The six difficulty/format cells retain their original scoring bounds (22 match points, 44 board points; 50 Swiss teams or 12 round-robin teams). Both Quick and Boards mean scores decrease from Normal to Master to Grandmaster in each format. This is an ordinary-draft cohort, not a replacement for the exceptional-squad difficulty calibration in the separate difficulty audit.

A post-UI verification reruns indices 0–3 under Quick and Boards in every cell (48 tournaments). The table below compares those same four seeds before and after. Every recorded metric, including placing, reserve changes and fatigue, is identical. The large pre-change sample remains applicable because the frozen module comparison differs only in added UI content keys in `content.js`; every engine/rules/profile/trait module is byte-identical. We do not present the four-seed check as another 128-squad measurement.

| Format | Difficulty | n | Quick MP before → after | Boards MP before → after | Changed trial outcomes |
| --- | --- | ---: | --- | --- | ---: |
| Swiss | Normal | 4 | 16.25 → 16.25 | 18.25 → 18.25 | 0 / 8 |
| Swiss | Master | 4 | 16.25 → 16.25 | 16.25 → 16.25 | 0 / 8 |
| Swiss | Grandmaster | 4 | 13.00 → 13.00 | 12.50 → 12.50 | 0 / 8 |
| Round robin | Normal | 4 | 16.25 → 16.25 | 17.00 → 17.00 | 0 / 8 |
| Round robin | Master | 4 | 14.50 → 14.50 | 16.25 → 16.25 | 0 / 8 |
| Round robin | Grandmaster | 4 | 11.75 → 11.75 | 13.25 → 13.25 | 0 / 8 |

The full unchanged engine/save/catalogue characterization also passes; only the intentionally changed match-preparation HTML fixture is updated. Current rules remain `career-traits-6/squad-profiles-4/olympiad-8/competitive-draft-1/era-balanced-1`, catalogue release `6ca89d23a277f6b2c28ff9a82e2e4933913fd185917e719d0af49ebbfdffad40`. The measurement JSON records both module graphs, Node version and the executable audit’s SHA256.

### Limits

The primary policy optimises current board order after the shared reserve decision. It does not search complete future Swiss paths, and it cannot use future results or daily swings. The separate greedy policy searches all 120 current lineups. Ordinary Quick Draft squads do not cover every deliberately specialised draft or all player combinations. One 128-squad cohort supports the reported average effects; close reserve-policy differences remain unresolved. No historical-strength or biographical claim follows from these fictional numerical rules.

## UI and compatibility

The match sheet gains optional Board alternatives disclosures. Each row names the incoming starter and the board they leave. Classic shows trait/style bonuses on the destination board and the total board-point change over both swapped boards. Expert gets condition/counter notes without new rating-derived estimates. The existing selectors and move buttons still apply changes. Both players’ forecast cards identify preferred reference conditions, opponent-specific trait/style effects and load after playing; the existing reserve comparison retains rest recovery and immediate substitution costs.

Swap consequences re-resolve the two affected boards through the production resolver using the visible forecast’s fixed performance and readiness. They do not play a round or regenerate a fixture. Tests compare every proposed swap with the subsequent simulation, including both user sides and both formats.

No manually approved runtime wording is replaced. All added runtime text is under `copy.planning` in `dist/content.js`. The sourced career descriptions and fixed presets are untouched.

No save fields, rules fingerprints, catalogue release, record structures, daily seeds or selection policies change. Existing in-progress tournaments and completed/daily results resolve exactly as before. The new calculations are read-only and return no persisted data. Tests restore draft/active/completed/daily saves without changing their JSON, and validate a complete manually reordered tournament in each format.

Browser checks are added to the existing GitHub Actions browser QA for native keyboard disclosures, exact displayed swap deltas, unchanged storage, Expert privacy, and 320/390/1440px layouts. No local browser or e2e run is performed for this task.
