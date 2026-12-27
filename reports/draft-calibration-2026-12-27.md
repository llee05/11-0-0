# How well does Quick Draft read a close offer?

27 December 2026. Keep the current Quick Draft choices. Giving the estimate a wider sample of opposing traits and styles changed 56 of 512 squads. The change averaged −0.002 match points per tournament against the shipped estimate, with a paired 95% interval of −0.028 to +0.025. A captain's use of the starting four accounted for a much larger difference in how the estimate read a squad.

## What rating decides

The control is the [merged polish pass](https://github.com/llee05/11-0-0/pull/29), measured on the coordinator's [two recorded sets](../docs/refinement-pass-plan.md#draft-decisions). Earlier experiments with extra placement weight, explicit rotation, form and flat trait bonuses are documented in the [previous draft audit](draft-quality-2026-12-25.md).

On Profile's own offer paths, the shipped estimate passed up the highest **game** rating 136 times in 2,560 picks (5.31%). It passed up the highest **source** rating 237 times (9.26%). Ties cost zero. Profile beat the source-only policy by +0.107 MP per tournament [+0.049, +0.166]. Its gain against the game-rating policy was +0.005 [−0.041, +0.051]. The source-only comparison includes the game's adjustment between eras. Across the two sets, every difference in the first-ranked source and game IDs came on mixed-year Legends offers.

| Pick | Offers | Top two tied | Median top-two game Elo gap | Below game leader | Below source leader | Adds a condition | Adds a counter |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 512 | 22 | 37 | 19 | 40 | 465 | 121 |
| 2 | 512 | 23 | 30 | 32 | 56 | 341 | 117 |
| 3 | 512 | 22 | 37 | 30 | 44 | 232 | 91 |
| 4 | 512 | 15 | 36 | 34 | 53 | 187 | 84 |
| 5 | 512 | 20 | 34 | 21 | 44 | 122 | 67 |

In picks two through five, 149, 266, 309 and 373 choices shared at least one condition already covered. A specialist can add a condition and also overlap another player. Of the 136 lower-rated choices, 32, 46, 36, 17 and 5 stood first through fifth by game rating **among picks known at the time**. These ranks count existing ties ahead. Reserve decisions remain open until play.

On each lower-rated choice we compared the estimate with the best eligible game-rating alternative. In board points per 100 reference games, the ordered contributions to the average difference were as follows.

| Component | Chosen minus rating leader |
| --- | ---: |
| Source rating | −1.664 |
| Era adjustment | −0.477 |
| Net styles | −0.067 |
| Individual trait effects for both sides | +1.360 |
| Interactions between the two traits | −0.092 |
| Fatigue at stamina three, including the grinder rule | −0.010 |
| Actual stamina | −0.102 |
| Starting form | +0.062 |
| Integrated consistency swing | −0.002 |
| Steered mix before placement | +1.477 |
| Half-weighted placement | +1.029 |

Each step changes one part of the existing estimate. Direct traits resolve each side against an empty opposing trait, retaining the opposing style and rating for the gap calculation. The counter row then restores simultaneous effects. The steered-mix row includes averaging the condition-specific board probabilities. It also includes how the extra roster member changes the conditions for the rest of the squad. These numbers explain the choices the policy made. They do not establish that each term caused the corresponding gain in real matches.

## A broader reference opponent

The shipped draft models one quarter of opponents as untraited and universal and gives equal shares of the remainder to four archetypes. We tested all trait/style combinations expected from public registration. Each of the six fields had the same weight. All five registered members contributed equally. Normal used 32 independent registration seeds per format, starting at hexadecimal 52454653 and stepping by 997. Master and Grandmaster use a fixed field per format. Career players supplied their game presets. For other players the calculation integrated the full roll distribution, including the 25% chance of an empty trait. No actual tournament opponent, fixture, result, or daily roll entered the draft estimate.

The variant kept 2720 as the reference strength, the nine-start rotation, existing condition steering and half-weighted placement. It changed only the draft reference, including the per-condition deltas. Both captains and all simulation rules used the shipped arithmetic. The primary comparison used the unmodified audit with the candidate supplying picks only. Each seed contributed **one** paired MP difference after averaging its six fields.

| 256 drafts per set | Development 0 | Confirmation 4096 | Fresh check 8192 |
| --- | ---: | ---: | ---: |
| Shipped Profile below game leader (of 1,280) | 67 | 69 | 68 |
| Broader reference below game leader | 51 | 52 | 53 |
| Different squads from shipped Profile | 26 | 30 | 27 |
| Shipped Profile minus game rating, MP | +0.0234 | −0.0143 | −0.0046 |
| Broader reference minus game rating, MP | +0.0143 | −0.0091 | +0.0033 |
| Broader reference minus shipped Profile, MP [95%] | −0.0091 [−0.0385, +0.0203] | +0.0052 [−0.0391, +0.0495] | +0.0078 [−0.0204, +0.0360] |

The fresh check was declared before preparing the candidate. It is separate from the 512 published seeds. The isolated audits played 2,130, 2,250 and 2,160 distinct tournaments respectively. Reuse applied only to identical assigned squads on a seed. The original Rating, Profile and Coverage picks, traits, profiles and field results reproduced the raw baseline on both published sets.

A close offer was the exception. Profile passed up the game leader on 121 of 392 offers where the first two were 1–20 Elo apart, 13 of 889 at 21–40, one of 569 at 41–80 and none of 608 above 80. On one of 102 tied offers it took a player below both leaders. This pattern leaves little room for an estimate change to improve the strongest pick in a typical offer.

## What the captains obtained from drafted squads

We took the first 24 Profile drafts at each published offset and played each in all six fields with two captains. Quick uses the game's reserve recommendation. Boards uses the same recommendation and compares the 24 starter orders by neutral match expectation. Each captain played 288 tournaments with 12,672 user board starts. These were actually drafted squads, including their assigned starting form.

| Final squad rank by game rating | Starts of 11, Quick / Boards | Total load removed by rest, Quick / Boards | Fatigue penalty per start, Elo, Quick / Boards |
| ---: | ---: | ---: | ---: |
| 1 | 10.25 / 10.30 | 19.6 / 18.0 | 10.6 / 10.9 |
| 2 | 9.93 / 9.86 | 27.9 / 29.3 | 9.6 / 9.2 |
| 3 | 9.42 / 9.40 | 37.4 / 38.5 | 6.5 / 6.2 |
| 4 | 8.30 / 8.20 | 49.0 / 51.1 | 3.9 / 3.4 |
| 5 | 6.10 / 6.24 | 48.0 / 50.2 | 1.1 / 1.3 |

Nine starts treats the strongest player and reserve alike. The strongest player usually played ten or eleven times. The weakest averaged about six starts and recovered much of their load between games. For players starting cold (−2), the decay assumption predicted −2.97 Elo per actual Quick start. Observed form averaged −2.70. For players starting hot (+2), it predicted +3.17 and observed form averaged +6.22. Neutral starters averaged +1.92. Rest choices, opponents and intervening results affect these observations. They cannot isolate the causal value of starting form.

The opponent's mean game rating was 2735.0 for Quick and 2736.3 for Boards across the six fields. Roughly 33% of opposing starters were attacking, 29% positional, 20% universal and 18% defensive for either captain. The shipped reference uses 18.75%, 37.5%, 25% and 18.75%, respectively. The draft's steered mix predicted 17.2% theory, 32.7% sharp, 28.8% quiet and 10.6% each rook and minor. Quick encountered 18.0%, 34.4%, 29.1%, 9.3% and 9.2%.

For each played fixture we kept the four chosen starters, opponents, conditions, colours and readiness fixed. With daily swings neutral, we calculated board expectations under all 24 orders. Relative to their mean, Quick realised 30.4% of the available gain up to the best board-score order and Boards realised 98.1%. These figures include opponent matchups and colour. The draft's 50% weight applies only to estimated condition placement, so substituting either measured percentage for that weight would change the meaning of the estimate.

### Error in the units the estimate predicts

The full squad prediction is the mean of the five individual estimates plus one quarter of the squad's per-round condition value. The observation is each played board's expectation standardized to the draft reference. Keep the player's actual readiness and both sides' realised trait/style effects, set the opposing base to 2720, remove opposing fatigue, form and daily swing, then average both colours. Use all 44 user boards. This is a reference-score diagnostic along the realised path. The paired tournament MP below uses actual scores.

| Board points per 100 reference games | Quick, shipped → experiment | Boards, shipped → experiment |
| --- | ---: | ---: |
| Prediction minus observation | +1.40 → +1.33 | −1.28 → −1.35 |
| Mean absolute squad error | 1.53 → 1.46 | 1.47 → 1.52 |
| Mean absolute error in a matched substitution difference | 0.650 → 0.669 | 1.237 → 1.237 |

The broader mix trimmed absolute error slightly for a captain who kept the recommended order. It increased error for a captain who arranged the boards. It also failed to improve discrimination between the two alternatives in the paired drafts.

For the substitution we cycled the changed pick through the five slots and took the highest game-rated alternative to the actual Profile choice. We replayed the rest on its original per-slot streams and compared every subsequent offer, assignment and selected teammate. Twenty of 48 alternatives kept the suffix exactly. Twenty-eight changed an offer or its legality and were excluded from this paired comparison. All 48 original drafts still contributed to calibration. The 20 accepted pairs contributed 240 additional tournaments. Compared with the substitute, the original player gained +0.483 MP [+0.222, +0.745] with Quick and +0.200 [−0.284, +0.684] with Boards. These comparisons include clear leaders as well as close alternatives. They do not estimate the gain from taking a lower-rated specialist.

## Acceptance and reproduction

The shipped policy still misses the 6–35% lower-pick band on both sets. The leading policy on each set is Coverage. On offset 0 its gain of +0.0404 MP [−0.0108, +0.0915] misses the required +0.05 with a positive lower bound. On 4096 it leads Profile by less than 0.001 MP (−0.01367 against −0.01432). Its −0.17578 Swiss Master result also falls below the −0.15 field minimum. Profile's own worst field on that set is −0.08594. The +0.60 upper guard passes on both. Retain all three failures for integration where applicable.

The complete experimental tree played a further 2,046 and 2,142 tournaments on the published sets. All 512 Profile squads, their per-slot choices and their 3,072 field results matched the isolated candidate exactly. The unchanged comparator exited 1 on both sets. Coverage led at +0.0475 MP [−0.0045, +0.0995] and −0.0059 [−0.0667, +0.0549]. Both missed the gain target. The lower-pick shares were 3.98% and 4.06%. The experimental Coverage policy also failed the confirmation Swiss Master floor at −0.1797. The +0.60 upper guard passed.

The isolated candidate also missed the 6% floor on each seed set, lost to shipped Profile on the first set and missed the positive pooled paired interval. No change to the ranked identity or migration is proposed. The shipped squad generator, field ranking, gameplay and exceptional cohort retain their existing policy. The difficulty inputs supplied to the experiment comparator are frozen main controls. They supply no difficulty-rate measurement for the discarded reference.

On Node 26.7.0, use the coordinator's raw `before` directory and an empty directory for outputs. Prepare the alternative outside the repository. Run heavy commands sequentially.

```sh
node scripts/prepare-draft-reference.mjs "$OUT/reference"
for offset in 0 4096 8192; do
  node scripts/audit-drafts.mjs --runs 256 --workers 4 --offset "$offset" \
    --candidate "$OUT/reference" --output "$OUT/isolated-$offset.json"
done
for offset in 0 4096; do
  node scripts/audit-draft-calibration.mjs "$BEFORE/drafts-$offset.json" \
    "$OUT/reference" "$OUT/calibration-$offset.json"
done
node scripts/summarize-draft-calibration.mjs \
  "$OUT/calibration-0.json" "$OUT/calibration-4096.json"
```

For a complete candidate-tree comparison, run the unchanged `audit-drafts.mjs` directly with the generated reference directory as its adjacent `../dist`. Use the same `--runs`, `--workers` and published offsets, omitting `--candidate`. The experiment does this in a temporary directory containing the four original audit modules and the shared SQL catalogue loader. Pass the resulting raw reports as `--drafts` to the [unchanged comparator](../scripts/compare-balance.mjs), with the corresponding frozen main draft report as `--main-drafts`.

Main was `305ed933d43277e649f34df2bc1a901ea9a6b01a`, the coordinator foundation was `dc3bae4`, and the worker merge was `9d0c105`. The shipped runtime and maintained experimental generator are at `b1b0ed0`. The two frozen main draft-assignment hashes begin `f55987f6` and `f07a5009`. The catalogue release begins `92effab5`. Draft seeds use `(0x1bfda550 + (offset+i+1)*997) >>> 0` with the original independent slot streams. Tournament seeds use `(0x544f5552 + (offset+i)*1009) >>> 0`. Every raw isolated and candidate-tree report records the full engine hashes, draft assignments, results, rules and release.
