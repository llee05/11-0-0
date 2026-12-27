# Opposition and tournament balance · 27 December 2026

## Match preparation

A single-team forecast used to pair the field, plan both colour assignments for every match, prepare every team and resolve every board. A reserve recommendation did nearly the same work. Both now pair the full field and calculate the two possible colour assignments only for the user's match. They share the same preparation, planner and board resolver with the full round. The opponent projects the user's last played order under policy 3. The user's recommendation evaluates the announced opponent and places a substitute on the outgoing player's exact board.

The change preserves the registered field, schedule, fatigue curve, planner horizon, standings and save identity. The tested runtime is commit `51af23d` on parent `34ebddc`.

## Inputs and audit

The comparison starts at main commit `305ed933`, with diagnostics from coordinator commit `dc3bae4`. Node 26.7.0 ran the original difficulty and draft audits. The first and second difficulty samples used offsets 0 and 20000, each with 1,000 exceptional and 200 ordinary squads per field. All six fields shared the seeds and the assigned players within a sample. The full drafts comparison used 256 seeds each at offsets 0 and 4096. [Merged December polish pass](https://github.com/llee05/11-0-0/pull/29)

The SQL check starts with the edition and country-snapshot tables in an in-memory database. It reads all five source ranks and the original raw ratings, checks the source threshold on draft offers only, then builds historical teams in game-rating order. For Grandmaster, two SQL window rankings choose one edition per person worldwide and assign its board within its period federation. Game rating wins first, then latest year, federation and edition ID. The fifth board stays with its team when ranking by the unrounded total of the first four. Russia and the Soviet Union have separate entries. For Master, complete rosters claim their players in strength order. For Normal, cumulative lottery intervals implement the 30-point Swiss and 22-point round-robin weights on the field stream. Neither historical selector admits a player from another year or a pre-1927 Legends collection.

Run `node scripts/audit-opposition.mjs --offset 0` and repeat with `--offset 20000` to check all three difficulties in both formats. The defaults are 200 registration draws per field and 24 full ordinary games per field. Assertions compare the selected team IDs, federation, all five edition IDs and order against the SQL reconstruction. Played checks rebuild standings from board scores, including 2/1/0 match points, board points and full Sonneborn–Berger. They verify every pairing, the four starters and each player's load before and after play. Round-robin tournaments must contain all 66 distinct pairings. Swiss uses the existing closest-score pairing with backtracking.

## Measurements

All 14,400 individual W/D/L, match-point and board-point records match main. The two exceptional cohort assignment hashes and draft-index lists also match. Counts in the next table are out of 1,000 for each set. Brackets give Wilson 95% intervals in percentage points. The same numbers apply before and after.

| Field | Perfect at 0 [95%, %] | Perfect at 20000 [95%, %] | Pooled % [95%, %] | Target % | Exceptional mean wins, 0 / 20000 | Ordinary mean wins, 0 / 20000 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Swiss Normal | 58 [4.51–7.42] | 59 [4.60–7.54] | 5.85 [4.90–6.97] | 5–10 | 8.652 / 8.677 | 7.855 / 7.835 |
| Swiss Master | 11 [0.62–1.96] | 13 [0.76–2.21] | 1.20 [0.81–1.78] | 1–3 | 7.604 / 7.626 | 6.785 / 6.715 |
| Swiss Grandmaster | 4 [0.16–1.02] | 1 [0.02–0.56] | 0.25 [0.11–0.58] | 0–0.5 | 6.761 / 6.808 | 5.935 / 5.940 |
| Round robin Normal | 54 [4.16–6.98] | 62 [4.87–7.87] | 5.80 [4.86–6.91] | 5–10 | 8.547 / 8.578 | 7.605 / 7.425 |
| Round robin Master | 11 [0.62–1.96] | 10 [0.54–1.83] | 1.05 [0.69–1.60] | 1–3 | 7.346 / 7.386 | 6.065 / 6.050 |
| Round robin Grandmaster | 2 [0.05–0.73] | 2 [0.05–0.73] | 0.20 [0.08–0.51] | 0–0.5 | 5.780 / 5.874 | 4.550 / 4.635 |

All point estimates pass. In every format, cohort and set, mean wins decline from Normal to Master to Grandmaster. Ordinary drift was exactly zero. Every pooled confidence interval includes at least one band edge, with round-robin Master just one perfect run above the lower bound of 20 per 2,000.

## Registration and lineups in play

All 72,000 registrations matched the independent SQL selection, including all 360,000 edition slots. The 3,101 national lists contain 15,505 editions. Of those lists, 273 meet the source-rating draft threshold. Of the 245 people in the Grandmaster Swiss field, 39 appear for more than one federation in the sampled editions. For 24, an older edition had the same best game rating as the selected one. For example, the 2,760 game rating for `ISR-2010:fide:2805677` matched the 1992 Soviet edition, so the Israeli edition registered. At the 49-team cutoff Iran A had a four-board total of 10,649 and Latvia A had 10,642.

The original supplementary audit also reproduced the full registration statistics on both sets. The first-four and fifth-board columns give the mean game ratings at registration. Below 2700 counts whole historical lists whose top source rating was below the draft threshold.

| Field | First four, 0 / 20000 | Fifth, 0 / 20000 | Below 2700, 0 / 20000 |
| --- | ---: | ---: | ---: |
| Swiss Normal | 2631.94 / 2632.42 | 2568.33 / 2568.69 | 6,723 / 6,731 |
| Round robin Normal | 2711.37 / 2712.00 | 2654.84 / 2655.57 | 800 / 812 |
| Swiss Master | 2693.78 / 2693.78 | 2632.12 / 2632.12 | 5,000 / 5,000 |
| Round robin Master | 2753.61 / 2753.61 | 2690.09 / 2690.09 | 400 / 400 |
| Swiss Grandmaster | 2724.26 / 2724.26 | 2683.12 / 2683.12 | All-time teams |
| Round robin Grandmaster | 2787.34 / 2787.34 | 2761.18 / 2761.18 | All-time teams |

Both played-field JSON reports matched their main counterparts byte for byte. The following counts cover 48 completed ordinary games per field across the two seed sets. “Ever-present” counts teams with a player who started all eleven rounds. Fatigue is the round-eleven average penalty in game Elo. A colour run counts successive games played, skipping rests. The largest imbalance is the maximum absolute difference between a player's Whites and Blacks at any round.

| Opponents | Teams | Fifth never played | Mean fifth starts | Ever-present | Starts at load 100 | Final fatigue, board 1 / all | Longest colour run / largest imbalance |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Swiss Normal | 2,352 | 8 | 6.01 | 71.3% | 3,203 | 27.84 / 17.72 | 5 / 5 |
| Swiss Master | 2,352 | 2 | 6.11 | 69.0% | 2,690 | 25.94 / 16.95 | 5 / 5 |
| Swiss Grandmaster | 2,352 | 0 | 7.04 | 44.9% | 1,610 | 19.79 / 14.08 | 5 / 5 |
| Round robin Normal | 528 | 0 | 6.71 | 55.5% | 401 | 24.00 / 15.13 | 5 / 5 |
| Round robin Master | 528 | 0 | 5.80 | 61.0% | 454 | 23.23 / 17.02 | 5 / 4 |
| Round robin Grandmaster | 528 | 0 | 7.47 | 27.1% | 161 | 14.90 / 12.31 | 5 / 5 |

For each played lineup, all five legal reserves were evaluated against the same pre-round readiness and fixture. Opponents used the neutral projection, while the user's recommendation faced the announced AI lineup. The table shows how often the recovery-aware choice sacrificed immediate expected match points, then the mean size of that sacrifice **among those decisions**. Every last-round choice attained the best current expectation, within the planner's tie tolerance. A sacrifice before the last round can buy recovery for later matches.

| Field | AI decisions | AI sacrifices | Expected MP given up | User sacrifices / decisions | Expected MP given up | Mean base Elo lost on an AI substitution | Chosen expected MP, AI / user |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Swiss Normal | 25,872 | 4,344 | 0.0179 | 113/528 | 0.0216 | +2.00 | 1.007 / 1.575 |
| Swiss Master | 25,872 | 5,230 | 0.0228 | 91/528 | 0.0209 | +2.12 | 1.012 / 1.417 |
| Swiss Grandmaster | 25,872 | 5,487 | 0.0208 | 92/528 | 0.0233 | +1.53 | 1.021 / 1.321 |
| Round robin Normal | 5,808 | 1,348 | 0.0217 | 95/528 | 0.0172 | +1.99 | 0.974 / 1.518 |
| Round robin Master | 5,808 | 1,152 | 0.0286 | 68/528 | 0.0194 | +2.88 | 0.995 / 1.329 |
| Round robin Grandmaster | 5,808 | 904 | 0.0157 | 75/528 | 0.0230 | +1.69 | 1.038 / 1.073 |

The substitution column averages the rating of the rested player minus the rating of the incoming player. Later switches can bring the stronger player back, so this signed average is distinct from the readiness cost at the moment of the decision. The expectation column describes the actual path through the tournament. Later Swiss opponents depend on earlier results.

## Shorter reserve lookahead

In a separate experiment half the field planned two rounds ahead and half used the current three-round horizon. A second tournament reversed the assignment for every team, including the user. Within each pair we kept all player editions, starting forms, seeds and the automatic captain fixed. The entries below are mean match points per team for the shorter horizon minus the current horizon. Intervals use one observation per paired tournament, 24 pairs per field and offset. Swiss paths can change between legs. These are mixed-field comparisons.

| Field | Offset 0 [95%] | Offset 20000 [95%] |
| --- | ---: | ---: |
| Swiss Normal | -0.052 [-0.193, +0.090] | -0.082 [-0.197, +0.034] |
| Swiss Master | -0.007 [-0.156, +0.143] | -0.007 [-0.164, +0.151] |
| Swiss Grandmaster | -0.147 [-0.287, -0.007] | -0.170 [-0.316, -0.024] |
| Round robin Normal | -0.076 [-0.214, +0.061] | -0.132 [-0.234, -0.030] |
| Round robin Master | -0.007 [-0.163, +0.149] | -0.083 [-0.211, +0.045] |
| Round robin Grandmaster | -0.021 [-0.127, +0.086] | -0.076 [-0.233, +0.080] |

The two-round teams scored fewer match points on all twelve comparisons. In Swiss Grandmaster both independent intervals fell below zero. We retained the three-round planner.

## Preparation time

The paired benchmark alternated main and candidate first on successive passes. It used the same three difficulty fields per format, two warm-ups and ten measured pairs per field on Node 26.7.0. Catalogue configuration cleared field and planner caches outside each timed section. Forecast and recommendation used round six. Quick Sim started at registration with a completed draft. SHA256 matched for every full forecast, recommended lineup and completed save. The table gives medians over 30 observations per format, in milliseconds.

| Format | Operation | CPU before → after | Wall before → after |
| --- | --- | ---: | ---: |
| Swiss | Match sheet | 19.37 → 1.50 | 18.10 → 1.48 |
| Swiss | Reserve recommendation | 17.90 → 1.38 | 17.99 → 1.36 |
| Swiss | Quick Sim | 198.12 → 174.34 | 192.68 → 163.75 |
| Round robin | Match sheet | 3.54 → 0.81 | 3.49 → 0.80 |
| Round robin | Reserve recommendation | 3.19 → 0.81 | 3.20 → 0.78 |
| Round robin | Quick Sim | 39.12 → 34.88 | 33.40 → 28.91 |

One-minute load averaged 18.46 at the start and 17.85 at the end. Four earlier alternating whole-tree runs also reduced the two single-match operations. Round-robin Quick Sim in those runs rose from 32.18 to 35.92 ms median CPU as machine load changed. The timing claim is limited to the targeted operations. Browser paint, storage and network time were outside the measurement.

## Draft-policy controls and restore checks

The unchanged comparator reports the difficulty and draft checks separately. The lower-rated-pick floor is 6%, the required gain over the rating policy is at least +0.05 MP with its interval above zero, and the worst field must be at least −0.15 MP. The upper gain limit is +0.60 MP.

| Draft measure | Offset 0 | Offset 4096 |
| --- | ---: | ---: |
| Profile picks below the game-rating leader | 67/1,280 (5.23%) | 69/1,280 (5.39%) |
| Profile minus rating, MP [95%] | +0.023 [−0.039, +0.086] | −0.014 [−0.082, +0.054] |
| Coverage minus rating, MP [95%] | +0.040 [−0.011, +0.092] | −0.014 [−0.075, +0.048] |
| Worst field for the leading policy (Coverage), MP | 0.000 | −0.176 |

The assignment hashes, all paired policy outcomes and the full comparator JSON match main on both sets. The comparator exits 1 on each set. The lower-rated share and the leading policy's gain fail on both. Coverage narrowly leads Profile on confirmation and also misses the Swiss Master worst-field floor. Both upper gain checks pass. These are the draft failures already recorded on main.

The ruleset guard and independent ranked replay reference matched. All 72 probe saves and eight named saves restored under their recorded identities, including the active ranked ticket. The full engine suite also completed its 1,000 drafts and 100 tournaments.

A headless Chromium session opened the coordinator's frozen round-six match sheet at 320, 390, 820 and 1440 px in both themes. All eight screenshots matched the before PNG files byte for byte. Each view applied the recommendation, played one round, matched all four forecast player pairs, colours, conditions and probabilities, and restored the saved round. Preparation left loads untouched. The integration pass covers the remaining browser flows and production builds.

Raw before/after reports, both comparator exit codes, source hashes, the two-horizon experiment recipe, timing samples and matched screenshots are in the `opposition/` directory alongside the [coordinator’s before evidence](../docs/refinement-pass-plan.md#shared-baseline).
