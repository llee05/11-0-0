# Simulation audit · 25 December 2026

Worker 2 of the polish pass ([plan](../docs/polish-pass-plan.md#worker-2--tournament-simulation-and-difficulty)). This audit covers both formats and all three difficulties on `68dd9db` with Worker 5's output-preserving replay commit merged. It records two changes, both registered under a new opponent policy, `historical-fields-3`:

1. Swiss Normal draws its field with a flatter strength weighting, which brings its exceptional perfect-run rate back inside the 5–10% band.
2. Colour allocation projects your next four from the board order you last played. This removes long same-colour runs for your players.

Tournaments registered under `historical-fields-1` and `-2` keep their fields and colours, so no active save retires. `RULES_VERSION` and the catalogue are unchanged. All figures are fictional game-balance measurements, not historical strength estimates.

Node 26.7.0, catalogue `92effab5…182f97be`, rules `career-traits-7/squad-profiles-4/olympiad-9/competitive-draft-2/era-balanced-1`. The machine had 12 cores shared with other work, and load averages are noted with timings.

## Summary of findings

| Area | Finding | Action |
| --- | --- | --- |
| Board probabilities and draws | Consistent with prediction in every field | None |
| White advantage | Observed White score equals the model's | None |
| Condition selection | Independent per board, weighted by both registered rosters | None (Worker 1 owns steering) |
| Colour allocation | Your players get long same-colour runs; opponents do not | Fixed under `historical-fields-3` |
| Swiss pairings | Leader meets the closest score, not the Dutch fold | Justified; unchanged |
| Round-robin schedule | Circle method, every pair once | None |
| Opponent field selection | Swiss Normal perfect runs below band (4.45% pooled) | Fixed under `historical-fields-3` |
| AI lineups and reserves | No measurable weakness worth its cost | None |
| Fatigue, form and consistency | Accumulate and recover as specified; planner sees no future swings | None |
| Board order | AI in rating order, user free; forecasts equal simulation | None |
| Tie-breaks and standings | Correct; final identifier tie-break is negligible | None |

## Method

- **Telemetry:** 100 ordinary Quick Sim tournaments per field on main, using the difficulty-audit draft and tournament seeds. The experiment scripts are kept with the polish-pass evidence, outside the repository.
- **Colour runs:** 30 Normal Quick Sims per format from the ruleset guard's seed formula; the engine test checks the first twelve.
- **Opponent planning:** mixed-population experiments. Every seed is played four ways: no change, every opponent changed, and even- or odd-registered opponents changed. Each opponent's match points with the change are compared with its match points without it, against the same mixed field. This head-to-head gain is the decision-quality measure. "All changed minus none" gives the difficulty effect on your Quick Sim team.
- **Difficulty:** `scripts/audit-difficulties.mjs`, on the plan's seed sets, development offsets and one extra independent offset. The paired comparison against main uses `scripts/compare-balance.mjs`.

## Board probabilities, draws and White

The probability grid in `scripts/audit-simulation.mjs` sums to one and keeps the expected score for every rating gap and draw shift. Across 100 tournaments per field (26,400 games per round-robin field, 110,000 per Swiss field), observed rates match predicted rates:

| Field | Draws observed / predicted | White score observed / predicted |
| --- | ---: | ---: |
| Swiss Normal | 42.9% / 42.7% | 0.546 / 0.546 |
| Swiss Master | 43.0% / 42.9% | 0.545 / 0.547 |
| Swiss Grandmaster | 43.3% / 43.6% | 0.547 / 0.547 |
| Round robin Normal | 40.3% / 40.8% | 0.545 / 0.544 |
| Round robin Master | 41.8% / 41.9% | 0.552 / 0.548 |
| Round robin Grandmaster | 43.6% / 43.7% | 0.550 / 0.549 |

The draw model gives 50% at equal ratings, falling by a factor of e every 600 points of gap, and is clipped so that the expected score is preserved. The 28-point White advantage gives about 0.54 at equal strength, as in elite team play. Neither needs a change.

## Condition selection

Each board draws its kind, ending and time pressure from its own fixture/board seed. The kind is weighted by the traits of both registered rosters (`contextWeights`, `STEERING_PULL` 1), so substitutions and board moves cannot change a condition. This was confirmed by the existing substitution tests and by `audit-simulation.mjs` probes. Steering belongs to Worker 1.

## Colour allocation

**Finding.** Colours alternate by board, and each match sets only board 1's colour. The allocator chooses it by projecting both teams' next four and penalising imbalance and repeated colours.

Opponents always play in rating order, so their projection is exact. You don't. Manual play, the recommendation, Auto-rotate and Quick Sim all keep your board order and put a substitute in the rested player's exact board. Main projected your next four in rating order anyway. After the first rotation the projection was wrong, and the allocator kept giving the same colour to the player it had placed on the wrong board.

Main, 100 Quick Sims per field. A run is consecutive games with the same colour, rests skipped.

| Field | Your longest run | Opponents' longest run | Your games at run ≥ 5 | Opponents' games at run ≥ 5 |
| --- | ---: | ---: | ---: | ---: |
| Swiss Normal | 11 | 5 | 159 | 11 |
| Swiss Master | 10 | 5 | 169 | 13 |
| Swiss Grandmaster | 9 | 5 | 121 | 14 |
| Round robin Normal | 9 | 5 | 111 | 11 |
| Round robin Master | 11 | 5 | 172 | 3 |
| Round robin Grandmaster | 11 | 5 | 152 | 4 |

Opponents played 50 or 12 times as many games as you, so their counts are far smaller relative to their totals. One Quick Sim on main gave Mikhail Tal Black in seven of his nine games, the last seven in a row.

**Fix.** Under `historical-fields-3`, your projection starts from the order you last played, or registration order before round one. It applies the same exact-slot substitute rule, in colour allocation and in the opponents' view of your team. It uses played history only, so a proposed board move or substitution still cannot change a fixture. This is tested for both policies.

The longest run and largest imbalance per team, over 30 seeds per format on Normal:

| | Your longest run | Your largest imbalance | Opponents' longest run |
| --- | ---: | ---: | ---: |
| Main, Swiss | 7 | 8 | 5 |
| Fixed, Swiss | 4 | 3 | 6 |
| Main, round robin | 9 | 7 | 5 |
| Fixed, round robin | 4 | 3 | 5 |

`tests/engine.test.mjs` now requires a longest run of at most 4 and an imbalance of at most 4 for your team in twelve seeds per format. `scripts/audit-simulation.mjs` reports runs for your team and opponents separately.

**Difficulty effect.** Each team still has two Whites per match, so the fix changes who gets White, not how many. Over 200 paired ordinary seeds per field, your match-point change is −0.10, −0.13 and −0.01 (round robin Grandmaster, Master, Normal) and −0.06, −0.16 and +0.04 (Swiss Grandmaster, Master, Normal). Every 95% interval includes zero.

**Versioning.** This is a colour (fixture) rule, which the plan's table assigns to `SIMULATION_RULESET`. Under that bump, the 72-save probe would carry forward every draft and every save at rounds 0 and 1, but only 8 of 12 at round 3, 2 of 12 at round 6 and none at round 10. Firstmate approved option B instead: the projection is gated on the tournament's recorded opponent policy. Registered tournaments keep their recorded colours and no save retires. This deviates from the plan's table, which reserves the opponent policy for opponent-only decisions.

## Swiss pairings and round-robin schedules

Round one pairs the top half against the bottom half by seeding rating. Later rounds use the existing score-group matcher. In standings order, each team takes the unmet opponent closest in match points, then board points, with backtracking.

FIDE Olympiads use the Dutch system, which pairs the top half of a score group against its bottom half. The adjacent matcher puts a leader against the strongest teams on the same score. In 300 Swiss Normal Quick Sims by exceptional squads, you met the top seed in 291 and the second seed in 267. Your first dropped match came in round two 77 times.

This is the main reason Swiss perfect runs are rare. Changing it would change every Swiss field's difficulty and invalidate every played Swiss save, so it is left as the calibrated design and recorded as a limitation. No repeated pairing is possible.

Round robin uses the circle method in registration order: every pair meets once in eleven rounds, independent of results. Validation checks each round against `roundRobinPairs`.

## Opponent field selection

**Normal Swiss was below its band.** On main, exceptional perfect runs in Swiss Normal pool to 89 of 2,000 (4.45%) over the baseline and confirmation seeds, below the 5–10% band. The 12 December calibration measured 5.5% on one cohort. Across four 1,000-squad sets main gives 53, 36, 44 and 53, so the true rate is about 4.6%.

**Lever.** Normal draws strength-weighted editions without replacement, one per federation. Strong federations are almost always present, and the weight scale only decides which of their editions appears. Raising the scale (the rise in four-board mean that doubles an edition's weight) weakens the field's tail much more than its top. Mean over 200 fields:

| Scale | Field mean | Top-ten mean |
| ---: | ---: | ---: |
| 20 (main) | 2645.3 | 2737.8 |
| 22 | 2642.5 | 2736.8 |
| 30 | 2632.8 | 2732.6 |
| 40 | 2621.8 | 2729.7 |

Changing the scale changes every Normal field's whole draw sequence, so each scale is effectively a fresh field sample per seed and small steps are lost in noise. Development runs, exceptional 11–0–0 per 1,000 squads:

| Scale | Offset 0 | Offset 1000 | Pooled |
| ---: | ---: | ---: | ---: |
| 20 | 53 | 53 | 5.30% |
| 21 | 42 | — | — |
| 22 | 50 | — | — |
| 26 | 65 | 55 | 6.00% |
| 30 | 62 | 71 | 6.65% |
| 35 | 68 | 60 | 6.40% |
| 40 | 78 | — | — |

Scale 30 is the smallest round value on the plateau. Its field mean is 12.5 points lower than main's and its top ten 5 points lower. The plan's round-robin precedent moved that format's scale from 20 to 22.

**Confirmation.** This used the field change alone, the candidate run once on each set:

| Seed set | Main | Scale 30 |
| --- | ---: | ---: |
| Baseline, offset 0 | 53 | 62 |
| Confirmation, offset 20000 | 36 | 61 |
| Extra independent, offset 40000 | 44 | 54 |

Pooled over the plan's two sets, the candidate gives 123 of 2,000 (6.15%), inside the band; main gives 4.45%. Ordinary Quick Draft mean wins move by +0.165, +0.065 and +0.025. The full audits of the final tree, which also has the colour fix, are under [Final balance](#final-balance).

**Other fields are unchanged.** `historical-fields-3` registers exactly the same opponents as `historical-fields-2` for Master and Grandmaster in both formats and for round-robin Normal (unit-tested over 20 seeds). Registered `-1` and `-2` tournaments keep their fields: a `-2` Swiss Normal tournament validates and replays exactly. Every one of the 72 probe saves restores unchanged, and its 60 tournaments replay exactly.

Master stays deterministic (strongest non-overlapping top fives). Grandmaster stays the all-time A/B field.

## AI lineup and reserve decisions

Opponents choose a reserve by maximising expected match points over up to three rounds. The current fixture uses exact matchups against the opponent's neutral projection; later rounds use averaged reference effects against a 2720 reference board. Main, 100 tournaments per field:

| Field | Teams whose fifth-rated player never played | Teams with someone playing all 11 | Mean fatigue, round 11 (Elo) | Board 1 fatigue, round 11 |
| --- | ---: | ---: | ---: | ---: |
| Swiss Normal | 40 of 4,900 | 72% | 17.8 | 28.0 |
| Swiss Master | 4 of 4,900 | 67% | 16.8 | 25.7 |
| Swiss Grandmaster | 1 of 4,900 | 46% | 14.2 | 20.0 |
| Round robin Normal | 0 of 1,100 | 55% | 15.1 | 23.8 |
| Round robin Master | 0 of 1,100 | 61% | 17.2 | 23.1 |
| Round robin Grandmaster | 0 of 1,100 | 26% | 12.1 | 14.5 |

Reserves play. Top boards carry the most fatigue because their rating lead outweighs the cost. Whether that is a weakness was tested with three alternative planners in the mixed-population experiment (head-to-head match points per opponent per tournament, mean [95% interval]):

| Field | Reference = field mean (120 seeds) | Reference = own seeding (120) | Five-round horizon (60) |
| --- | ---: | ---: | ---: |
| Swiss Normal | +0.018 [−0.040, +0.075] | +0.045 [−0.015, +0.105] | +0.042 [−0.039, +0.124] |
| Swiss Master | −0.054 [−0.114, +0.007] | +0.039 [−0.029, +0.108] | +0.079 [−0.030, +0.188] |
| Swiss Grandmaster | +0.003 [−0.048, +0.054] | +0.012 [−0.046, +0.069] | +0.062 [−0.033, +0.157] |
| Round robin Normal | −0.021 [−0.053, +0.011] | +0.036 [−0.010, +0.081] | +0.047 [−0.046, +0.140] |
| Round robin Master | +0.029 [−0.011, +0.068] | +0.019 [−0.015, +0.053] | +0.070 [−0.033, +0.172] |
| Round robin Grandmaster | −0.008 [−0.060, +0.043] | −0.015 [−0.071, +0.040] | +0.038 [−0.043, +0.118] |

A field-dependent reference board brings no consistent gain, so 2720 is not a weakness. A five-round horizon helps every field slightly: about +0.06 match points per tournament, significant only when pooled. It costs roughly 5 to 25 times the planner search on the server-validated replay, whose CPU Worker 5 has just halved. It is not adopted. The three-round horizon stays, and planners still never see future results, conditions or daily swings.

## Fatigue, form and consistency

- **Fatigue:** load changes only after a played round: playing adds 14 − stamina, resting removes 30, and load above 24 costs 0.5 Elo a point, halved for grinders. Mean opponent fatigue rises from 0 in rounds 1–2 to 12–18 Elo by round 11, with a 38 Elo maximum. Your Quick Sim team follows the same curve.
- **Form:** form moves one level when a game beats or misses its expectation by more than 0.15 and drifts one level towards neutral while resting.
- **Consistency:** daily swings are drawn per seed, round, team and player.

Validation checks all three histories in full. No inconsistency was found between forecast, planner, simulation and validation.

## Board order, tie-breaks and standings

- **Board order:** opponents play in era-balanced rating order, which validation enforces. You may permute your four active boards, and substitutes keep the vacated board. Forecasts equal simulation for identical inputs, which the existing tests cover.
- **Standings:** sorted by match points, then Sonneborn–Berger (opponents' current match points times points scored), board points and seeding rating. The last key is the team identifier, which places `YOU` after the others. It decides only a complete tie on all four values and has no measurable effect.

## Final balance

Full audits of the final tree (both changes, `historical-fields-3`): 7,200 tournaments per seed set and 4,608 draft-policy observations per set, with `compare-balance.mjs` against main's raw before-evidence reports on identical seeds ([comparator output](simulation-audit-2026-12-25.json)). The exceptional assignment hashes equal main's (`6f3a6679…`, `72ce4c6c…`), as do the draft assignment hashes (`f55987f6…`, `f07a5009…`). Load average was 4–13 on the shared machine.

Exceptional 11–0–0 per 1,000 squads, then pooled over 2,000 squads:

| Format | Difficulty | Main, 0 / 20000 | New, 0 / 20000 | Main pooled | New pooled | Band |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Modern Swiss | Normal | 53 / 36 | 58 / 59 | 4.45% | **5.85%** | 5–10% |
| Modern Swiss | Master | 13 / 13 | 11 / 13 | 1.30% | 1.20% | 1–3% |
| Modern Swiss | Grandmaster | 3 / 0 | 4 / 1 | 0.15% | 0.25% | 0–0.5% |
| Early round robin | Normal | 65 / 69 | 54 / 62 | 6.70% | 5.80% | 5–10% |
| Early round robin | Master | 12 / 8 | 11 / 10 | 1.00% | 1.05% | 1–3% |
| Early round robin | Grandmaster | 2 / 2 | 2 / 2 | 0.20% | 0.20% | 0–0.5% |

Every field passes on both sets and pooled. Swiss Normal is back in its band. With the colour fix it pools to 5.85%, against 6.15% for the field change alone. Round-robin Master stays above its floor.

Round-robin Normal is the one other field that moved. Its paired exceptional wins change by −0.028 [−0.070, +0.014] and −0.016 [−0.060, +0.028] per tournament, both intervals including zero. Its pooled rate falls from 6.70% to 5.80%, still inside the band. That field's registration is unchanged, so the change comes from the colour fix: opponents now plan against your actual board order.

Mean wins, exceptional / ordinary (main's ordinary in brackets):

| Format | Difficulty | Offset 0 | Offset 20000 |
| --- | --- | ---: | ---: |
| Modern Swiss | Normal | 8.65 / 7.86 (7.56) | 8.68 / 7.84 (7.66) |
| Modern Swiss | Master | 7.60 / 6.79 (6.88) | 7.63 / 6.72 (6.71) |
| Modern Swiss | Grandmaster | 6.76 / 5.94 (5.89) | 6.81 / 5.94 (5.98) |
| Early round robin | Normal | 8.55 / 7.61 (7.56) | 8.58 / 7.43 (7.46) |
| Early round robin | Master | 7.35 / 6.07 (6.08) | 7.39 / 6.05 (5.99) |
| Early round robin | Grandmaster | 5.78 / 4.55 (4.58) | 5.87 / 4.64 (4.74) |

Ordinary mean wins stay within ±0.35 of main everywhere. The largest move is Swiss Normal's +0.30, the deliberate correction. Mean wins fall strictly from Normal to Master to Grandmaster in every format, cohort and seed set.

The draft-strategy rows are unchanged: Profile takes a lower rating on 5.23% and 5.39% of picks, the same picks as main. They still fail their PR #28 targets, which belong to Worker 1. Paired against main, each draft policy gains between +0.06 and +0.10 match points per tournament, with intervals including zero; this follows from the Swiss Normal field.

## Versions and saves

- New tournaments, Quick Sims and ranked tickets record `historical-fields-3`. `-1` and `-2` stay valid for registered tournaments; an unknown policy throws.
- `RULES_VERSION`, `SAVE_VERSION` and the catalogue are unchanged. `tests/fixtures/ruleset-guard.json` records the new identity and retires `-2`, keeping its transcripts.
- Leaderboard boards are keyed by opponent policy, so new boards open. Accepted entries on `-2` boards stay browsable. An active ranked run under `-2` no longer restores, because its ticket is bound to that server identity. The plan's table already says ranked saves never carry forward, and the leaderboard is not deployed.
- The captured-save test (`tests/save-carry-forward.test.mjs`) now accepts any registered valid opponent policy. When the policy differs, it expects the ranked save to restore to null and every other captured save to restore unchanged. Firstmate approved this edit; the fixture was not re-recorded.

## Remaining limitations

- The Swiss matcher is not the Dutch system (see above).
- Perfect-run rates are rare events: a 1,000-squad set has a 95% interval of about ±1.4 points at 6%.
- The colour fix applies only to tournaments registered under `historical-fields-3`.
- The five-round planner gain is real but small and was not adopted for CPU reasons.
