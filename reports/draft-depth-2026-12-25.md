# Draft depth: when is a lower-rated specialist the better pick?

Release-pass Worker 1 report, 25 December 2026. It follows the [16 December draft audit](draft-strategy-2026-12-16.md) and the [release-pass plan](../docs/release-pass-plan.md#worker-1--drafting-and-strategic-depth). All numbers describe fictional game rules, not historical playing strength.

## Summary

* On the coordinator rules, Quick Draft's estimate took a strictly lower game rating on 26 of 1,280 picks, never by more than 20 points. It gained nothing over a pure rating draft. Composition was not part of the estimate, and each specialist met their condition at the same rate on every squad.
* Two rule changes are measured here. Condition specialists now make their condition kind more likely in their team's matches (`olympiad-9`). Quick Draft's estimate adds what each candidate contributes to the squad already drafted (`competitive-draft-2`). Trait effects, profiles, fatigue and opponent selection are unchanged.
* The mechanics-aware draft now takes a lower rating on 67 picks (5.2%), passing up as much as 32 points. It gains +0.052 match points per tournament over the rating draft (95% interval −0.009 to +0.113). On the 62 seeds where it passed up a higher rating, it gained +0.220 MP (−0.003 to +0.444).
* Two of the four draft-depth rows still fail, both narrowly: the lower-rated share (5.2% against a 6% floor) and the interval lower bound (−0.009 against 0). This is the plan's documented fallback. It is the best measured candidate, and the integration report should list these two rows.
* Difficulty is preserved. Five perfect-run rows and all six ordinary-win rows pass. Swiss Normal is a WARN (4.9%). Pooled with the fresh cohort it reaches 4.85%, just below the 5% floor. The coordinator rules pool lower on the same cohorts, at 4.70% (see [Difficulty](#difficulty)).

## Reproduction

Catalogue `6ca89d23a277f6b2c28ff9a82e2e4933913fd185917e719d0af49ebbfdffad40`, Node 26.7.0, seeds and policies as in the [plan](../docs/release-pass-plan.md#seed-collection).

```sh
node scripts/audit-drafts.mjs --runs 256 --workers 4 --output /tmp/drafts.json
node scripts/audit-difficulties.mjs --pool 10000 --runs 1000 --overall 200 --workers 5 --output /tmp/difficulty.json
node scripts/compare-balance.mjs --baseline reports/release-pass-baseline-2026-12-24.json \
  --difficulty /tmp/difficulty.json --drafts /tmp/drafts.json --output /tmp/comparison.json
```

Worker count does not change results. The candidate draft audit has assignments hash `f2a7c8e7…5edd71b4f5`. The SHA256 of `JSON.stringify(trials.map(t => t.results))` is `fbedcb0e…2ffc69871`, and of the picks `9dc5635c…79c16a367`. It played 2,088 distinct tournaments for 4,608 policy observations.

The mechanism counts in the next section walk the Profile path for the same 256 draft seeds without playing tournaments. The placement measure plays 24 Quick Draft squads (draft seeds `1000 + i`, tournament seeds `2000 + i`, Normal) in both formats with the recommended lineup.

## What decided picks on the coordinator rules

| Mechanism | Coordinator rules | Effect on the pick |
| --- | --- | --- |
| Rating gap inside an offer | Median gap between the two highest eligible game ratings 34 points (quartiles 25 and 78). Only 234 of 1,280 offers had a rival within 20 points. | One Elo is worth about 0.18 board points per 100 games near 50%, so a median gap is about 6 points per 100 games. |
| Specialist bonus | Averaged over the reference mix, a specialist's trait and style net about −0.3 Elo. In their best condition they gain about +50 Elo. | The value of a specialist depends almost entirely on how often their condition appears. |
| Condition frequency | Uniform: each kind on one board in four, one in eight for a single ending type. Drafted specialists met their condition on 27.3% of boards whatever the squad. | Nothing about the rest of the squad changed a specialist's value. |
| Board placement | The captain sees each fixture's conditions and can permute the four starters. The best permutation adds 0.092 projected board points per round after the recommended lineup, about 1.0 per event, and changes the order in 90% of rounds. | Real, but `draftValue` scored each player alone against a fixed reference, so the draft could not see it. |
| Reserve and fatigue | The [captaincy audit](captaincy-2026-12-12.md) found 0.59 to 1.16 MP per event from rotation. In this audit every policy rested a different player about 8.5 times per event and carried a similar fatigue penalty (6.9 Elo per board). | Stamina changed four picks in the 16 December sensitivity check. Rotation is valuable for every squad, so it hardly separates candidates. |

In short, ratings decided picks because a specialist's value was the same in every squad and the estimate had no way to value placement. Making the bonuses bigger would not change that. It would only add variance, which the plan rules out.

## Rule changes

### Condition steering (`olympiad-9`)

`matchContext` in `dist/traits.js` now takes weights for the four condition kinds. Each kind starts at 1. Every player with a condition trait in either registered roster adds 1 (`STEERING_PULL`) to their kind, split equally for intuitive and time-trouble players. Counter, universal and other condition-free traits add nothing. `matchSetup` derives the weights from both teams' full registered rosters, reserve included, so substitutions, board order and proposed lineups cannot change a fixture. Time pressure and the rook/minor ending split are unchanged. Equal weights draw exactly as before from the same random stream.

Five drafted specialists on the Profile path now meet their condition on 36.6% of boards, against 27.3% before. A squad of three sharp-play specialists meeting an average opponent expects sharp play on about 52% of boards rather than 25%. Opponents' specialists steer the same way, so the rules stay symmetric.

### Composition-aware estimate (`competitive-draft-2`)

`draftEstimates` in `dist/engine-draft.js` returns each candidate's existing `draftValue` (`individual`) plus `composition`: the change in `squadConditionValue` when the candidate joins the drafted players, scaled by 5/4 because each player starts four rounds in five. `squadConditionValue` integrates all 70 combinations of four board conditions under the squad's steered mix (undrafted slots and the opponent are average rosters). For each combination it takes the best of the 24 starting orders for every reserve choice. Half of that ideal placement (`PLACEMENT_WEIGHT`) is counted, because the captain will not always realise it, and the rest at the unplaced average. Per-condition expected scores come from the new `conditionOutlook` in `dist/player-profile.js`, which splits the existing `profileOutlook` reference by condition. Its weighted mean equals `profileOutlook` exactly, so the individual part of the estimate is unchanged.

`rankedCandidates`, `completeDraft`, Quick Sim and the ranked automatic draft now pass the squad's traits and profiles. Opponent field selection, offer weights and every trait, style, stamina, form and fatigue value are unchanged. `TRAIT_RULESET` and `PROFILE_RULESET` are therefore unchanged.

Composition spreads candidates by a median of 3.5 points per 100 games (75th percentile 4.3, maximum 7.7), about 19 Elo. That is enough to beat a typical small rating gap, but not a large one.

## Draft strategy results

256 paired seeds per field, three policies. MP means match points per tournament. Paired changes compare with Rating on the same seed.

| Measure | Baseline Profile | Candidate Profile | Candidate Coverage |
| --- | ---: | ---: | ---: |
| Picks strictly below the highest eligible rating | 26 (2.0%) | 67 (5.2%) | 43 (3.4%) |
| Largest rating passed up | 20 | 32 | |
| Squads different from the rating draft | 33 | 71 | 55 |
| Paired MP over rating, six-field mean [95%] | −0.018 [−0.064, +0.028] | +0.052 [−0.009, +0.113] | +0.012 [−0.036, +0.061] |
| Worst field | Round robin GM −0.098 | Swiss GM −0.047 | Swiss GM −0.059 |
| Seeds that passed up a higher rating: mean MP change [95%] | −0.153 [−0.577, +0.271] (24 seeds) | +0.220 [−0.003, +0.444] (62 seeds, 35 ahead, 23 behind) | |

| Format | Difficulty | Rating MP | Profile MP | Paired change [95%] | Profile titles (Rating) |
| --- | --- | ---: | ---: | ---: | ---: |
| Swiss | Normal | 17.82 | 17.90 | +0.078 [−0.082, +0.238] | 130 (129) |
| Swiss | Master | 16.34 | 16.57 | +0.234 [+0.039, +0.430] | 85 (76) |
| Swiss | Grandmaster | 15.40 | 15.35 | −0.047 [−0.227, +0.133] | 48 (44) |
| Round robin | Normal | 17.98 | 17.97 | −0.008 [−0.082, +0.066] | 141 (137) |
| Round robin | Master | 15.96 | 15.98 | +0.023 [−0.077, +0.124] | 107 (100) |
| Round robin | Grandmaster | 13.02 | 13.05 | +0.031 [−0.092, +0.155] | 32 (31) |

Coverage is the 16 December heuristic. It still filters candidates by the individual `draftValue` within 0.01 of the leader, so it no longer adds much to Profile.

Rating still matters: the best policy gains far less than the 0.6 MP ceiling, and the median offer gap of 34 points is still decisive. The intervals are descriptive, without adjustment for multiple comparisons.

### Comparison with acceptance ranges

| Check | Value | Baseline | Target | Status |
| --- | ---: | ---: | --- | --- |
| Profile picks below the highest eligible rating | 5.23% | 2.03% | 6–35% | FAIL |
| Best mechanics-aware policy (Profile), paired MP over rating | +0.052 [−0.009, +0.113] | −0.018 | ≥ +0.05, interval above 0 | FAIL |
| Worst field for Profile (Swiss Grandmaster) | −0.047 | −0.098 | ≥ −0.15 | PASS |
| Rating still matters: Profile gain | +0.052 | −0.018 | ≤ +0.6 | PASS |

During development, eight further variants with stronger or weaker steering and different placement weights were run on 128 seeds. Their exact settings were not kept, so they are not evidence here. None passed both failing rows. Variants that took more lower-rated players (up to 7.7%) gained less (+0.009 MP), and the one variant with an interval above zero on 128 seeds gained +0.001 on the next 128. Raising the composition weight above the value the captain can actually realise would raise the lower-rated share by choosing worse squads. That would meet the metric without creating a better decision, so the candidate keeps the measured weight.

## Difficulty

Exceptional means the top decile of 10,000 Quick Draft squads; ordinary means the first 200 drafts. Bands: Normal 5–10%, Master 1–3%, Grandmaster 0–0.5%.

| Format | Difficulty | Exceptional 11–0–0 | Wilson 95% | Baseline | Exceptional mean wins (baseline) | Ordinary mean wins (baseline) | Status |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Modern Swiss | Normal | 49 / 1000 (4.9%) | 3.73–6.42% | 5.5% | 8.56 (8.52) | 7.54 (7.71) | WARN, see fresh cohort |
| Modern Swiss | Master | 14 / 1000 (1.4%) | 0.84–2.34% | 2.0% | 7.67 (7.76) | 6.79 (6.91) | PASS |
| Modern Swiss | Grandmaster | 3 / 1000 (0.3%) | 0.10–0.88% | 0.3% | 6.85 (6.85) | 5.98 (6.00) | PASS |
| Early round robin | Normal | 65 / 1000 (6.5%) | 5.13–8.20% | 7.2% | 8.55 (8.58) | 7.54 (7.61) | PASS |
| Early round robin | Master | 12 / 1000 (1.2%) | 0.69–2.09% | 1.6% | 7.37 (7.37) | 6.08 (6.10) | PASS |
| Early round robin | Grandmaster | 2 / 1000 (0.2%) | 0.05–0.73% | 0.1% | 5.82 (5.78) | 4.58 (4.50) | PASS |

All six ordinary-win rows pass (largest change −0.165 wins, Swiss Normal). Exceptional assignment hash `51cf85bb…57201208`.

Swiss Normal is a WARN: 4.9% sits outside the band but its interval overlaps it. As the plan requires, it was rerun on the fresh cohort (`--offset 1000`, exceptional assignment hash `25f2ab87…8c9448ad`): 48 of 1,000 (4.8%, 3.64–6.31%). Pooled, the candidate has 97 of 2,000 (4.85%), just below the 5% floor.

The same fresh cohort on the coordinator rules gives 39 of 1,000 (3.9%, 2.87–5.29%), so the baseline pools to 94 of 2,000 (4.70%). The candidate is therefore no harder than the baseline on Swiss Normal. The baseline itself falls below the band on this larger sample: its offset-0 rate of 5.5% was at the upper end of its own interval. On the fresh cohort, mean wins are 8.47 for the candidate and 8.46 for the baseline (exceptional), and 7.76 and 7.74 (ordinary). This pass does not retune opponent selection, so the integration report should note that Swiss Normal's pooled rate sits slightly below its target band under both rule sets.

## Concrete offers

`tests/squad-strategy.test.mjs` fixes three offers from the catalogue with fixed traits and profiles (none of these players has a career trait). Ratings are era-balanced game ratings; the traits are test assignments, not claims about these players' styles. In each, Quick Draft's estimate, `rankedCandidates`, `completeDraft` and the averaged round-one forecasts all prefer a strictly lower-rated specialist. The comparison markup shows the reason.

| Squad so far | Highest rating in the offer | Specialist preferred |
| --- | --- | --- |
| Attacker, tactician and dynamic player, all attacking | Spain 2020: Francisco Vallejo Pons (2690) as an endgame specialist | David Anton Guijarro (2681) as a sacrificer |
| Endgame, rook-ending and grinder players, all positional | Czech Republic 2014: David Navara (2665) as an attacker | Viktor Laznicka (2653) as an endgame specialist |
| Positional, coordinator and exchange players, all positional | Yugoslavia 1956: Borislav Ivkov (2751) as a tactician | Svetozar Gligoric (2740) as a positional player |

In every case the specialist has the lower individual estimate and the higher composition value. Expert mode shows neither number.

## Presentation

* Draft cards and **Compare candidates** list the condition kinds each specialist steers toward. Classic adds the board the candidate would likely take in the current squad, their squad fit, Quick Draft's pick and the trade-off against the highest-rated candidate in points per 100 games. Expert shows only the steering notes and the existing condition and counter notes.
* **Squad options** shows the expected share of each condition kind for the current squad against an average opponent.
* Match preparation adds **Specialist placement**: the best arrangement of the four starters for the visible boards, with each move, its condition and whether it is preferred. **Use this board order** applies it through `setBoardOrder`. Classic shows the projected board-point change; Expert omits it. Nothing changes until the captain applies it, and the fixture, colours and daily performance stay fixed.

## Limits

These policies test whether a mechanics-aware draft beats a rating draft on ordinary offers without rerolls. They do not establish an optimal draft. The composition estimate assumes average opponents and average players in empty slots. Condition steering changes the rate of conditions, never which boards a team is paired on.
