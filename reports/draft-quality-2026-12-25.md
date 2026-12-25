# Draft quality: can Quick Draft's estimate make better picks?

Polish-pass Worker 1 report, 25 December 2026. It follows the [draft depth report](draft-depth-2026-12-25.md) and works to the [polish-pass plan](../docs/polish-pass-plan.md#worker-1--drafting-strategy-and-gameplay-balance). All numbers describe fictional game rules, not historical playing strength.

## Summary

* PR #28's two failing draft-depth rows reproduce exactly on main. Quick Draft takes a lower rating on 67 of 1,280 picks (5.2%). Its gain over a pure rating draft is +0.052 MP per tournament (−0.010 to +0.114). On the confirmation seeds it is 69 picks (5.4%) and −0.023 (−0.096 to +0.051).
* Lower-rated picks are rare because of the offers, not a blind spot in the estimate. Within an offer, the top two eligible candidates are a median 34 Elo apart. The non-rating part of the estimate separates candidates by about 21 Elo (one standard deviation). Only 1.4% of the other candidates gain enough from traits, style, form, stamina and squad fit to cover the rating gap.
* The estimate undervalues traits on average: realised, they are worth 1.6–1.7 times its prediction. It also misses five specific situations, listed [below](#where-the-estimate-undervalues-a-player). But most of the missing value is common to every traited player, so correcting it barely changes which candidate is best.
* Eight changes to the existing estimate were measured against main's Quick Draft on identical seeds. None beat it with an interval above zero. The variant that best fits measured trait value raises lower-rated picks to 12–14%, but it loses 0.132 MP per tournament on the baseline seeds (−0.241 to −0.022). That is the "more lower-rated picks from worse squads" outcome the plan rejects.
* **No rule changes.** `competitive-draft-2` stays. Saves, the guard fixture, Quick Draft, Quick Sim, Classic estimates and every difficulty row are unchanged. The only code change is an optional `--candidate` policy in `scripts/audit-drafts.mjs` that reproduces these paired comparisons.

## Reproduction

Node 26.7.0, catalogue `92effab5…182f97be`, rules `career-traits-7/squad-profiles-4/olympiad-9/competitive-draft-2/era-balanced-1`, seed formulae as in the [plan](../docs/polish-pass-plan.md#seed-sets). Main is `fm/ep-01-coordinator` (`e134b18`), whose outcomes equal `68dd9db`.

```sh
node scripts/audit-drafts.mjs --runs 256 --workers 6 --output drafts.json
node scripts/audit-drafts.mjs --runs 256 --workers 6 --offset 4096 --output drafts-4096.json
# A candidate estimate: copy dist/, apply one change to engine-draft.js, then
node scripts/audit-drafts.mjs --runs 256 --workers 6 --candidate <copy of dist> --output candidate.json
```

Main's audits are the plan's before-evidence reports, with assignment hashes `f55987f6…` (offset 0, reproduced here) and `f07a5009…` (offset 4096). In a candidate audit every squad plays with this working tree's engine and audit captain, so only the draft decisions differ. `overall[policy=candidate].pairedVsProfile` is the paired change against main's Quick Draft. With `--candidate dist`, the candidate repeats Profile exactly; a test covers this.

The development runs below used 2,048 further seeds (offsets 50000 and 60000) with the same seed formulae, playing only the seeds where squads differ. Each official audit took 135–162 s with six workers, at a machine load average of 9–15 on 12 cores.

## The two draft rows on main

| Measure | Baseline seeds (offset 0) | Confirmation seeds (offset 4096) | Target |
| --- | ---: | ---: | --- |
| Profile picks strictly below the highest eligible rating | 67 (5.2%) | 69 (5.4%) | 6–35% |
| Profile paired MP over rating, six-field mean [95%] | +0.052 [−0.010, +0.114] | −0.023 [−0.096, +0.051] | ≥ +0.05, interval above 0 |

Both rows match the plan's baseline. Round robin Normal is negative on both sets (−0.035 and −0.051).

## Why only 5.2% of picks pass up rating

Measured on the 1,280 Profile offers of each seed set, walking main's own draft path:

| Quantity | Offset 0 | Offset 4096 |
| --- | ---: | ---: |
| Rating gap between the two highest eligible candidates: 10th percentile, median, 90th percentile | 13, 34, 125 | 11, 35, 131 |
| Each other candidate's non-rating advantage over the highest-rated one, in Elo equivalents: 10th percentile, median, 90th percentile (standard deviation) | −35, −6, +18 (21) | −34, −6, +18 (21) |
| Candidates whose non-rating advantage covers their rating gap | 1.5% | 1.4% |
| Rating passed up when Profile does take a lower rating: median, maximum | 15, 32 | 15, 45 |

Elo equivalents divide the estimate difference by the slope of `draftValue` at the highest-rated candidate's rating. A typical offer is an Olympiad nation's top five, spread over about 100 points. A candidate's traits, style, form, stamina and squad fit seldom add more than 20 points of value. Rating therefore decides about 95% of picks, and it should: the estimate's ranking of rating differences is the part with the strongest evidence. Rating also converts to results predictably: 10 Elo on all five players measured +0.504 MP per tournament (±0.023) on 1,200 random squads, the same rate as seen across squads. Trait value converts far less predictably (see below).

Raising the share without better squads would mean inflating trait or fit values, and the measurements below show that would lose match points.

## Where the estimate undervalues a player

Measured on random legal squads (offsets 100000–400000 in the draft-seed formula), all with the audit's boards captain in all six fields:

1. **Traits overall.** Turning every trait and style off costs a squad 1.79 MP per tournament (±0.03), 1.6 times the estimate's prediction. Removing one player's trait and style costs 0.376 MP (±0.023), 1.7 times its prediction. Most of this extra value is the same for every traited player: per game, about +0.032 score for having any trait, plus only 0.46 times the predicted individual difference and 1.13 times the predicted squad fit.
2. **Counter traits.** The captain places materialists and counterattackers against attacking-trait opponents, whom four starters meet on about half of fixtures. Realised value is about three times the estimate's (about 5.2 against 1.6 board points per 100 games). The estimate integrates condition kinds only, not opposing traits.
3. **Defensive and fatigue traits.** Defensive traits realise about 3.5 times their predicted squad value. The grinder's halved fatigue realises much more than predicted (0.31 against 0.02 MP, 29 squads), because the strongest players play almost every round, not four in five.
4. **The reserve role.** By final rating rank, squad members play 10.9, 10.6, 10.1, 8.9 and 3.6 of eleven rounds. A starter's trait realises about 1.9 times its prediction. The weakest player's realises 0.85 times, because that player mostly sits out. The estimate values every pick over nine games. About a quarter of main's lower-rated picks become the squad's weakest player.
5. **Starting form.** Form holds until a player rests, so it lasts longer than the estimate's decay of 0.65 per round, though not as long as a fixed chain from the starting level implies. Squad-level regression puts the current model at 1.2 times the realised value and an exact five-level form chain at 0.7 times. Starting form moves a candidate's estimate by at most 3.5 Elo-equivalents, so either error is small.

Placement is roughly right. The captain realises about three quarters of the ideal placement value (0.093 of 0.125 board points per round), against the estimate's assumed half. Consistency has almost no effect on any measure.

## Estimate changes measured against main

Each change replaces part of `draftValue` or `draftEstimates` only. MP is match points per tournament, paired with main's Quick Draft on the same seeds, as a six-field mean [95%].

| Change | What it models | Dev seeds (2,048 or 1,024) | Lower-rated share (dev) | Decision |
| --- | --- | ---: | ---: | --- |
| `PLACEMENT_WEIGHT` 1 | Full ideal placement | +0.005 [−0.023, +0.032] (1,024) | 8.2% | No gain |
| Full placement, best reserve (`best`) | Fits measured trait value best (gap to realised per-trait value halved) | −0.032 [−0.075, +0.010] (1,024) | 13.2% | Rejected |
| Exact form chain (`form`) | Item 5 | +0.003 [−0.006, +0.011] (2,048) | 5.7% | No gain |
| Form chain, one rest in round six | Rotation of a starter | +0.015 [+0.004, +0.026] (1,024); +0.001 over `form` | 5.7% | No gain |
| Planner rotation at the final pick | Item 4 | +0.008 [−0.006, +0.023] (1,024) | 6.7% | Rejected: passes up as much as 204 points when the fifth pick would rarely play |
| Same, with rotation-weighted squad fit | Item 4 | +0.007 [−0.008, +0.022] (1,024) | 6.6% | Rejected |
| +0.016 per game for any trait | Item 1, half the measured constant | +0.006 [−0.001, +0.012] (2,048) | 6.1% | No gain |
| +0.032 per game for any trait | Item 1, full measured constant | +0.002 [−0.007, +0.012] (2,048) | 6.5% | No gain |

The three leading changes were then run once on the plan's two seed sets:

| Change | Offset 0: lower-rated picks; squads changed; vs main [95%] | Offset 4096: same | Pooled 512 seeds vs main [95%] |
| --- | --- | --- | ---: |
| Exact form chain | 68; 9; −0.003 [−0.016, +0.010] | 72; 15; +0.010 [−0.024, +0.045] | +0.004 [−0.015, +0.022] |
| +0.016 per game for any trait | 71; 5; −0.008 [−0.029, +0.012] | 74; 4; +0.001 [−0.008, +0.009] | −0.004 [−0.015, +0.007] |
| Full placement, best reserve | 155; 100; **−0.132 [−0.241, −0.022]** | 180; 112; +0.013 [−0.075, +0.101] | −0.059 [−0.129, +0.011] |

Main's Profile takes 67 and 69 lower-rated picks on the same seeds, and 5.6% on the development seeds. None of the changes meets the plan's acceptance rule: a positive pooled gain with the interval above zero, and no loss on either seed set.

## Why better calibration does not mean better picks

The estimate predicts realised squad trait value with a correlation of only 0.27. The best-fitting variant raises it to 0.29. The largest errors are common to all traited players or depend on opponents and fixtures that the draft cannot see. Correcting the average undervaluation moves every traited candidate up together, so it rarely changes which one is best. When it does, it tends to favour a specialist over a higher-rated player, and the specialist's extra value then depends on starting, placement and opponents that the draft cannot guarantee. Full placement is the clearest case. It counts the specialist's best board for every lineup and reserve, so it takes twice as many lower-rated players and loses in five of six fields on the baseline seeds.

The remaining possible gain looks small. Squad-level regression on 3,000 random squads suggests that any re-weighting of the estimate's existing parts would gain at most about 0.02 MP per tournament. That is below what 512 paired seeds can detect (an interval half-width of 0.01–0.11 MP, depending on how many squads change).

## What the acceptance checks show

* **Draft rows:** unchanged from main (above). They remain the PR #28 failures to report at integration.
* **Difficulty rows:** unchanged. Quick Draft and the exceptional cohort are identical to main, so the plan's main audits apply as they stand.
* **Concrete offers:** no new cases, because no estimate change made a demonstrably better pick. The three PR #28 specialist cases (Spain 2020, Czech Republic 2014, Yugoslavia 1956) pass unchanged.
* **Rating still matters:** unchanged (+0.052 and −0.023 over rating).
* **Expert:** unchanged; no estimate is exposed.

## Limits

* Every outcome uses the audit's boards captain: the shared reserve planner plus the best board order for each fixture. A player who manages differently realises a different share of placement and rotation value.
* The random squads used for calibration are legal but not drafted squads; Quick Draft squads are stronger and more often fully traited.
* Development used 2,048 seeds, the official sets 512. Gains below about 0.01 MP per tournament cannot be distinguished from zero at these sizes.
* Opponent-dependent value (counters, defenders, prophylaxis) and the reserve's role could only be modelled with the opponent fields and rotation, which the draft does not know. The two rotation variants tested here did not help.
