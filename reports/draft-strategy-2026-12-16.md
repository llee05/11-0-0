# What is the highest rating worth in the draft?

## Comparison planned before play

Compare three legal strategies on ordinary offers with no rerolls. Give each the same random stream for each pick, the same tournament seed and the same captaincy decisions for a given lineup and fixture. Run every squad against Normal, Master and Grandmaster in both the 50-team Swiss and the 12-team round robin.

* Rating takes the highest eligible era-balanced game rating. Ties keep offer order.
* Profile uses Quick Draft's eleven-round estimate, including trait and style matchups, stamina, starting form and the distribution of consistency swings.
* Coverage starts from Profile. Among players within 0.01 expected board points per game of its leader, take the player adding the most new preferred conditions and counter matchups to the picks so far. Break ties in Profile order. This tests a small sacrifice in individual expectation for flexibility. It awards no squad bonus.

Use the existing three-round reserve planner and search all 24 starting orders against the visible opponent with neutral daily performance. This gives specialists the same chance to exploit a good matchup under every strategy. No one sees future fixtures or outcomes. A different pick can change subsequent offer weights and eligibility. Keep those consequences and record every pick against its own legal alternatives.

Compare match points within seeds, including an equal-weight average of the six differences **per seed** before computing the overall interval. Also report titles, match wins and placing. Inspect how often a strategy passes up a strictly higher rating and how often the resulting teams outperform each other. These policies test whether rating alone consistently wins. They cannot establish a globally optimal draft. Keep current coefficients unless there is clear evidence of a gameplay problem across fields.

## Reproduction

The audit uses the in-memory SQL catalogue from `cdaf247` with Node 26.7.0. Run it from the root on this branch. The measurements here used 64 trials at offsets 0 and 192 with 32 trials at offsets 64, 96, 128 and 160. Concatenate the trials in offset order when computing paired intervals.

```sh
node scripts/audit-drafts.mjs --runs 256 --workers 4 --output /tmp/drafts.json
```

For zero-based index `i` including offset, use `(0x1bfda550 + (i + 1) * 997) >>> 0` for the draft and `(0x544f5552 + i * 1009) >>> 0` for the tournament. The draft follows the separate pick streams in `audit-simulation.mjs`, XORing the draft seed with `Math.imul(slot + 1, 0x9E3779B1)`. The profile ordering is the production one. Quick Sim itself uses one continuous draft stream. The tournament uses the Boards policy from [the captaincy investigation](captaincy-2026-12-12.md). The JSON includes exact assignments, pick gaps, per-seed results, paired intervals and the Wilson title intervals from the balance audit. The complete engine and squad strategy modules are frozen before drafting. Source ratings, identities and assignments are left intact.

## What makes the pick change?

Among 1,280 offers on the Profile path, 42 tied for the highest game rating. Only 234 had a second eligible rating within 20 points of first, ties included. In the following sensitivity checks, change only the ranking calculation on the original Profile offers, then keep the actual Profile pick for the next roll. Each row is a separate comparison with the original top candidate from `rankedCandidates`.

| Change to the estimate for all five candidates | Picks changed |
| --- | ---: |
| No trait and universal style | 35 |
| Stamina 3 | 4 |
| Starting form 0 | 23 |
| Consistency 3 | 0 |

Consistency limits the size of the daily swing. Integrating that symmetric distribution barely separates players on mean score in these offers. This test does not measure the risk in a particular game. Stamina also has a limited effect on this pick order. The [captaincy investigation](captaincy-2026-12-12.md) found a larger impact from actually using the reserve, with 0.59 to 1.16 additional match points per event over leaving the same four players in.

A specific matchup can give a different answer. On 746 offers a strictly lower-rated candidate had a better expected score than **every** top-rated candidate in at least one of five reference situations. For each eligible candidate use `resolveBoard` with the game rating, assigned trait and style, White against a 2720 universal player without a trait, no readiness modifiers or time pressure. Compare win probability plus half the draw probability in theory, sharp play, quiet play and technical rook and minor-piece endings. This counts opportunities, without weighting their frequency or assuming a captain can choose the conditions.

Two examples from pick two illustrate the difference. These values describe the game only.

* Index 18 offers Russia 2018. Profile takes Peter Svidler (2754, starting form +2, opening specialist) over Vladimir Kramnik (2759, neutral form). Their reference scores are 0.5734 and 0.5686.
* Index 100 offers Yugoslavia 1958. Coverage takes Borislav Ivkov (2725) over Aleksandar Matanovic (2738). Ivkov's assigned profile adds quiet play, both technical endings and a counter to attacking opponents. The reference scores are 0.5186 and 0.5261.

## Tournament results

Each row has 256 trials. Match wins are the share of 2,816 matches won. Titles count first places after tiebreaks. Lower places are better. MP means match points. The last two columns compare with Rating on the same seed. Ahead and behind count strictly higher and lower MP totals, with ties omitted. The paired intervals use the captaincy audit's t approximation and are descriptive, without multiple comparison adjustment.

| Format | Difficulty | Strategy | Match wins | Titles | Mean place | Match points | Paired MP change [95% interval] | Ahead / behind |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Swiss | normal | rating | 72.8% | 46.1% (118) | 2.39 | 17.83 | reference | 0 / 0 |
| Swiss | normal | profile | 72.9% | 44.9% (115) | 2.33 | 17.79 | -0.039 [-0.149, 0.070] | 12 / 13 |
| Swiss | normal | coverage | 72.7% | 45.3% (116) | 2.34 | 17.79 | -0.047 [-0.157, 0.064] | 14 / 16 |
| Swiss | master | rating | 66.9% | 32.4% (83) | 3.69 | 16.67 | reference | 0 / 0 |
| Swiss | master | profile | 66.8% | 33.2% (85) | 3.70 | 16.62 | -0.051 [-0.156, 0.054] | 8 / 19 |
| Swiss | master | coverage | 67.0% | 32.8% (84) | 3.72 | 16.66 | -0.016 [-0.151, 0.120] | 12 / 19 |
| Swiss | grandmaster | rating | 59.7% | 12.9% (33) | 5.84 | 15.29 | reference | 0 / 0 |
| Swiss | grandmaster | profile | 59.8% | 14.8% (38) | 5.81 | 15.35 | 0.066 [-0.051, 0.184] | 15 / 10 |
| Swiss | grandmaster | coverage | 59.3% | 14.1% (36) | 6.00 | 15.26 | -0.027 [-0.156, 0.101] | 15 / 15 |
| Round robin | normal | rating | 74.8% | 54.3% (139) | 1.80 | 17.98 | reference | 0 / 0 |
| Round robin | normal | profile | 74.8% | 54.7% (140) | 1.80 | 18.02 | 0.043 [-0.031, 0.117] | 16 / 8 |
| Round robin | normal | coverage | 74.9% | 55.1% (141) | 1.79 | 18.03 | 0.055 [-0.027, 0.136] | 17 / 8 |
| Round robin | master | rating | 62.0% | 35.9% (92) | 2.57 | 15.87 | reference | 0 / 0 |
| Round robin | master | profile | 61.9% | 37.1% (95) | 2.61 | 15.84 | -0.027 [-0.108, 0.053] | 10 / 12 |
| Round robin | master | coverage | 62.0% | 37.5% (96) | 2.56 | 15.87 | 0.004 [-0.079, 0.087] | 14 / 11 |
| Round robin | grandmaster | rating | 47.3% | 14.5% (37) | 4.53 | 13.05 | reference | 0 / 0 |
| Round robin | grandmaster | profile | 46.6% | 14.5% (37) | 4.60 | 12.95 | -0.098 [-0.175, -0.020] | 8 / 18 |
| Round robin | grandmaster | coverage | 46.7% | 14.5% (37) | 4.59 | 12.97 | -0.078 [-0.157, 0.001] | 11 / 21 |

## Decision

The highest game rating is a strong default. Profile took a strictly lower rating on **26 of 1,280** picks, Coverage on **24**. Neither gave up more than 20 points. Across 256 seeds, including ties broken differently, Profile changed 33 squads and Coverage 38. Coverage diverged from the Profile choice on its own offers 22 times. Reusing an identical assigned squad within a seed and field left 1,818 distinct tournaments for 4,608 policy observations.

Rating did not consistently win. Profile averaged −0.018 MP relative to Rating across the six fields (95% interval −0.064 to +0.028), Coverage −0.018 (−0.071 to +0.035). Grandmaster round robin favoured Rating over Profile by 0.098 MP, the only one of twelve individual intervals to exclude zero. All three won exactly 37 titles there. Small title differences in other fields also went both ways.

Identical picks can conceal the effect of a choice. Looking only at the 24 seeds where Profile passed up a strictly higher rating, eight improved their six-field average and the mean change was −0.153 MP (−0.577 to +0.271). For Coverage, 11 of 22 improved and the mean was −0.053 (−0.546 to +0.440). These small, selected groups leave the value of individual sacrifices uncertain.

Keep the existing rules. The evidence supports showing how a specialist affects both sides of a board swap and what a rest costs now and saves next round. It gives no reliable target for changing trait bonuses, daily swings or stamina. Increasing variability to force different picks could penalise a favourite and reward an underdog. The coverage heuristic is one way to choose among close candidates, and the outcomes do not establish that all composition strategies are equivalent.

The catalogue release is `6ca89d23a277f6b2c28ff9a82e2e4933913fd185917e719d0af49ebbfdffad40`. The rules are `career-traits-6/squad-profiles-4/olympiad-8/competitive-draft-1/era-balanced-1`. The SHA256 of `JSON.stringify(trials.map(t => t.results))` in seed order is `efc2ced624595f9db6e1ef7c3a24318eaff2a4788d5453132eedbd0505e236a7`.

## After the gameplay presentation changes

Replayed the same 256 draft and tournament seeds in eight batches of 32. All 4,608 policy observations in the table above are also the after results. The exact draft assignments, pick IDs, ratings passed up and per-seed outcomes compared equal, including wins, match and board points, placing, reserve changes and average fatigue cost. The result hash above matched. The SHA256 of `JSON.stringify(trials.map(t => t.picks))` was `4ebf1f191723cd30d497c368fc6ec46300e1be6714d2070185d2f381c1f43b46` both times.

Only `content.js` and `squad-strategy.js` changed in the audit's frozen graph. The changes expose the separate board gains and losses, the cost of playing versus resting, the actual stakes of the last match and the recorded title margin. The reveal marks a decisive upset when the winner had at most a one-in-five chance and was less likely to win than the opponent. This is a presentation threshold. The historical records, automatic draft order, simulation, saved rules and ranked transcripts are unchanged.
