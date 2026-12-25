# Release pass integration · 25 December 2026

This report covers the integrated tree for the [release-pass plan](../docs/release-pass-plan.md): the coordinator, then Worker 2 (leaderboard), Worker 4 (historical data and QA), Worker 1 (drafting) and Worker 3 (presentation), merged in that order. All numbers describe fictional game rules, not historical playing strength.

## Identity

| | Coordinator (`0a6038d`, retired) | Integrated |
| --- | --- | --- |
| Catalogue release | `6ca89d23…bfdffad40` | `92effab5…182f97be` |
| Rules | `career-traits-6/squad-profiles-4/olympiad-8/competitive-draft-1/era-balanced-1` | `career-traits-7/squad-profiles-4/olympiad-9/competitive-draft-2/era-balanced-1` |
| Opponent policy | `historical-fields-2` | `historical-fields-2` |
| Ranked replay | `1` | `1` |

- `olympiad-9` and `competitive-draft-2` are Worker 1's rules: condition steering and the squad-aware draft estimate (see [draft depth](draft-depth-2026-12-25.md)).
- The catalogue release is Worker 4's sourced identity and label corrections (see [data audit](data-audit-2026-12-25.md)).
- `career-traits-7` is carried by the integration. Worker 4's identity links attach career traits to eight more opponent editions: Botvinnik in 1972 and Najdorf in 1972–1984. The project rules require a trait rules bump when career-trait assignments expand. Worker 1 did not change `TRAIT_RULESET`, so the integration bumped it once. No trait effect, definition or profile changed.
- `tests/fixtures/ruleset-guard.json` was regenerated once on the merged tree. The coordinator identity is retired with its transcripts.

## Balance against the release-pass baseline

These are full-size runs on the integrated tree with the plan's seeds. They used 2 worker processes; the worker count does not change results. Node 26.7.0.

### Difficulty (7,200 tournaments)

Exceptional means the top decile of 10,000 Quick Draft squads; ordinary means the first 200 drafts. Exceptional assignment hash `6f3a6679…3c9e5db7`.

| Format | Difficulty | Exceptional 11–0–0 | Wilson 95% | Baseline | Exceptional mean wins | Ordinary mean wins (baseline) | Result |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Modern Swiss | Normal | 53 / 1000 (5.3%) | 4.1–6.9% | 5.5% | 8.59 | 7.56 (7.71) | PASS |
| Modern Swiss | Master | 13 / 1000 (1.3%) | 0.8–2.2% | 2.0% | 7.69 | 6.88 (6.91) | PASS |
| Modern Swiss | Grandmaster | 3 / 1000 (0.3%) | 0.1–0.9% | 0.3% | 6.79 | 5.89 (6.00) | PASS |
| Early round robin | Normal | 65 / 1000 (6.5%) | 5.1–8.2% | 7.2% | 8.58 | 7.56 (7.61) | PASS |
| Early round robin | Master | 12 / 1000 (1.2%) | 0.7–2.1% | 1.6% | 7.37 | 6.08 (6.10) | PASS |
| Early round robin | Grandmaster | 2 / 1000 (0.2%) | 0.1–0.7% | 0.1% | 5.82 | 4.58 (4.51) | PASS |

All six perfect-run rates are inside their target bands and all six ordinary mean-win rows are within ±0.35 of the baseline. No row needed the fresh-cohort rerun. Worker 1's Swiss Normal WARN (4.9% on the coordinator catalogue) does not recur on the corrected catalogue.

### Draft strategy (256 paired seeds, 4,608 policy observations)

Assignments hash `f55987f6…6ef366d2`.

| Measure | Baseline | Integrated | Target | Result |
| --- | ---: | ---: | --- | --- |
| Profile picks strictly below the highest eligible rating | 26 / 1,280 (2.0%) | 67 / 1,280 (5.2%) | 6–35% | FAIL (narrow) |
| Profile paired MP over rating, six-field mean [95%] | −0.018 [−0.064, +0.028] | +0.052 [−0.010, +0.114] | ≥ +0.05, interval above 0 | FAIL (lower bound) |
| Worst field for Profile | −0.098 (round robin GM) | −0.035 (round robin Normal) | ≥ −0.15 | PASS |
| Rating still matters | | +0.052 | ≤ +0.6 | PASS |

| Format | Difficulty | Rating MP | Profile MP | Paired change [95%] | Profile titles (Rating) |
| --- | --- | ---: | ---: | ---: | ---: |
| Swiss | Normal | 17.79 | 17.93 | +0.137 [−0.024, +0.297] | 127 (117) |
| Swiss | Master | 16.42 | 16.45 | +0.027 [−0.121, +0.176] | 79 (77) |
| Swiss | Grandmaster | 15.09 | 15.22 | +0.129 [−0.047, +0.305] | 40 (38) |
| Round robin | Normal | 18.00 | 17.96 | −0.035 [−0.112, +0.041] | 142 (138) |
| Round robin | Master | 15.96 | 15.98 | +0.023 [−0.077, +0.124] | 107 (100) |
| Round robin | Grandmaster | 13.02 | 13.05 | +0.031 [−0.092, +0.155] | 32 (31) |

Two draft-depth rows still fail, as Worker 1 reported on the coordinator catalogue. This is the plan's documented fallback: Worker 1 submitted the best measured candidate rather than adding variance. The mechanics-aware draft now passes up a higher rating more than twice as often and moves from a slight loss to a gain over the rating draft. The gain's interval still includes zero.

## Ranked replay cost

`npm run audit:ranked` (nine replays: three seeds for each difficulty) on the integrated rules. The machine was shared with other work (load average about 24), so the unoptimised engine ran under the same conditions for comparison.

| Engine | CPU per replay | Median |
| --- | ---: | ---: |
| Integrated, unoptimised (Worker 2's `a3d2145` reversed) | 1,110–1,670 ms | 1,320 ms |
| Integrated | 250–900 ms | 310–340 ms (two runs) |

Every replay scored identically under both engines. An unoptimised copy of the integrated tree also reproduces the ruleset guard exactly. That copy recorded `tests/fixtures/ranked-replay-reference.json`, so the equivalence tests compare the optimised engine against an independent reference under the new rules.

## Reproduction

```bash
node scripts/audit-difficulties.mjs --pool 10000 --runs 1000 --overall 200 --workers 2 --output /tmp/difficulty.json
node scripts/audit-drafts.mjs --runs 256 --workers 2 --output /tmp/drafts.json
node scripts/compare-balance.mjs --baseline reports/release-pass-baseline-2026-12-24.json \
  --difficulty /tmp/difficulty.json --drafts /tmp/drafts.json --output /tmp/comparison.json
```

`compare-balance.mjs` exits with status 1 because of the two draft-depth FAIL rows above.
