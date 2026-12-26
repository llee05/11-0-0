# Polish pass integration · 26 December 2026

This report records the integration of the five polish-pass branches under [the polish-pass plan](../docs/polish-pass-plan.md), measured on the merged tree against `68dd9db` (main after PR #28). Node 26.7.0 on a 12-core machine shared with other work; load averages are given with timings.

## Identity and saves

| | `68dd9db` | Integrated |
| --- | --- | --- |
| `RULES_VERSION` | `career-traits-7/squad-profiles-4/olympiad-9/competitive-draft-2/era-balanced-1` | unchanged |
| Catalogue release | `92effab5…182f97be` | unchanged |
| Opponent policy for new tournaments | `historical-fields-2` | `historical-fields-3` |
| `SAVE_VERSION`, `HISTORY_VERSION`, `RANKED_VERSION` | 4, 1, 1 | unchanged |

Only the opponent policy changed. It is recorded on each tournament, so tournaments registered under `historical-fields-1` or `-2` keep their fields and colours. No `SAVE_UPGRADES` entry is needed, because the rules and catalogue identity is unchanged.

- All 72 probe saves captured on `68dd9db` validate, restore unchanged, and their 60 tournaments replay exactly (`node scripts/audit-carry-forward.mjs --check` reports every group as current).
- `tests/replay-probe.test.mjs` now captures the probe under `historical-fields-2` and checks it against the recorded `68dd9db` digest. On Worker 2's branch that check had been skipped after the policy change, and the replay check covered only new-policy tournaments. Both policies are now replayed.
- An unfinished ranked run issued under `historical-fields-2` no longer restores as a ranked game, because its ticket is bound to that server identity. Ranked saves never carry forward under the plan, and the leaderboard is not deployed.

## Balance

Exceptional means the top decile of 10,000 Quick Draft squads (1,000 tournaments per field and seed set). Ordinary means the first 200 Quick Draft squads. The seed sets are the baseline (offset 0) and the confirmation set (offset 20000).

| Format | Difficulty | 11–0–0, main (0 / 20000) | 11–0–0, integrated (0 / 20000) | Main pooled | Integrated pooled [Wilson 95%] | Band |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Modern Swiss | Normal | 53 / 36 | 58 / 59 | 4.45% | **5.85%** [4.90–6.97] | 5–10% |
| Modern Swiss | Master | 13 / 13 | 11 / 13 | 1.30% | **1.20%** [0.81–1.78] | 1–3% |
| Modern Swiss | Grandmaster | 3 / 0 | 4 / 1 | 0.15% | **0.25%** [0.11–0.58] | 0–0.5% |
| Early round robin | Normal | 65 / 69 | 54 / 62 | 6.70% | **5.80%** [4.86–6.91] | 5–10% |
| Early round robin | Master | 12 / 8 | 11 / 10 | 1.00% | **1.05%** [0.69–1.60] | 1–3% |
| Early round robin | Grandmaster | 2 / 2 | 2 / 2 | 0.20% | **0.20%** [0.08–0.51] | 0–0.5% |

| Format | Difficulty | Exceptional mean wins, main → integrated (0 / 20000) | Ordinary mean wins, main → integrated (0 / 20000) |
| --- | --- | ---: | ---: |
| Modern Swiss | Normal | 8.59 → 8.65 / 8.43 → 8.68 | 7.55 → 7.86 / 7.66 → 7.83 |
| Modern Swiss | Master | 7.69 → 7.60 / 7.65 → 7.63 | 6.88 → 6.79 / 6.71 → 6.71 |
| Modern Swiss | Grandmaster | 6.79 → 6.76 / 6.82 → 6.81 | 5.88 → 5.93 / 5.97 → 5.94 |
| Early round robin | Normal | 8.57 → 8.55 / 8.59 → 8.58 | 7.56 → 7.61 / 7.46 → 7.42 |
| Early round robin | Master | 7.37 → 7.35 / 7.40 → 7.39 | 6.08 → 6.07 / 5.99 → 6.05 |
| Early round robin | Grandmaster | 5.82 → 5.78 / 5.89 → 5.87 | 4.58 → 4.55 / 4.74 → 4.63 |

- All twelve perfect-run rows and all twelve ordinary rows pass `scripts/compare-balance.mjs` on both seed sets. Ordinary mean wins stay within ±0.35 of main. Mean wins decrease from Normal to Master to Grandmaster in every format and cohort on both sets.
- Swiss Normal moves into its band through the `historical-fields-3` field weights. The other fields change only through the colour fix, and every paired exceptional change in those fields has a 95% interval that includes zero.
- The merged tree reproduces Worker 2's final audits exactly: the same tables, per-tournament results and assignment hashes (`6f3a6679…3c9e5db7`, `72ce4c6c…6d0bef0e`). Only the module hashes of `trait-data.js` and `content.js` differ, from text changes.

Timings: 345 s and 365 s per difficulty audit with two workers (load 4.5–9.5).

### Draft strategy

Quick Draft's rules (`competitive-draft-2`) are unchanged, so it makes the same picks: 67 of 1,280 lower-rated picks (5.2%) on the baseline seeds and 69 (5.4%) on the confirmation seeds. The draft assignment hashes equal main's (`f55987f6…6ef366d2`, `f07a5009…3e7cfbac`). Worker 1 measured eight estimate changes against main on identical seeds, and none was a measurable improvement ([draft quality report](draft-quality-2026-12-25.md)).

| Paired MP over the rating draft, six-field mean [95%] | Main, offset 0 | Integrated, offset 0 | Main, offset 4096 | Integrated, offset 4096 |
| --- | ---: | ---: | ---: | ---: |
| Profile (Quick Draft's estimate) | +0.052 [−0.010, +0.114] | +0.023 [−0.039, +0.086] | −0.023 [−0.096, +0.051] | −0.014 [−0.082, +0.054] |
| Coverage | +0.041 [−0.006, +0.088] | +0.040 [−0.011, +0.092] | −0.036 [−0.093, +0.022] | −0.014 [−0.075, +0.048] |

The two PR #28 draft-depth rows still fail on both sets, as on main. On the confirmation seeds, the comparator's "worst field" row now also fails. The comparator applies that row to whichever mechanics-aware policy has the higher mean. Coverage now edges Profile in the fourth decimal (−0.0137 against −0.0140), so the row reports Coverage's Swiss Master result: −0.176, against −0.184 on main. Profile's worst field is −0.086, inside the −0.15 floor. Quick Draft did not get worse.

## Replay cost

Ranked replay in local workerd (`npm run audit:ranked`). Three alternating runs per tree under the same load (5.5–6.0), nine replays per run:

| Tree | Process CPU median | V8 active median | Range | Normal / Master / Grandmaster median |
| --- | ---: | ---: | ---: | ---: |
| `e134b18` (main's outcomes) | 400 ms | 237 ms | 260–770 ms | 560 / 390 / 340 |
| Integrated | 210 ms | 109 ms | 120–590 ms | 350 / 160 / 200 |

The integrated tree replays `historical-fields-3` tournaments, so the two trees replay different Swiss Normal fields. The local leaderboard Worker test replayed a 22-decision run in 145 ms of wall time.

Output equivalence: after only the replay optimisation was merged, the ruleset guard and `tests/fixtures/ranked-replay-reference.json` matched unchanged, with the reproducibility check enabled. After the policy change, the reference was recorded again from a copy of the simulation branch with the optimisation commit reverted, so it reflects the unoptimised engine on the new policy. The merged tree reproduces that reference exactly, and the unoptimised copy matches the same ruleset guard.

## Remaining limitations

- Perfect runs are rare events. Swiss Master (1.20%) and round-robin Master (1.05%) have pooled intervals whose lower ends fall below 1%.
- The colour fix applies only to tournaments registered under `historical-fields-3`.
- The draft-depth targets from PR #28 remain unmet. Worker 1 found that they cannot be met by choosing better squads.
- Li Chao's attacking career trait still has no supporting source ([history audit](history-audit-2026-12-25.md)). Changing it would need `career-traits-8` and a save decision.
