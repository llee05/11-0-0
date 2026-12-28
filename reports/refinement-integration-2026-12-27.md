# Refinement integration · 27 December 2026

Quick Draft keeps its existing choices.
The proposed reference mix changed 56 of 512 squads and lost 0.002 match points per tournament on average, with a paired 95% interval from −0.028 to +0.025.
The [draft study](draft-calibration-2026-12-27.md) and its reproducible experiments are included.
The experimental policy stays out of the game.

## Scope and history

The control is `305ed933d43277e649f34df2bc1a901ea9a6b01a`, the [previous integration](https://github.com/llee05/11-0-0/pull/29).
The [measurement plan](../docs/refinement-pass-plan.md) at `dc3bae4` adds diagnostics without changing the control engine.
The merge order was [reliability](reliability-refinement-2026-12-27.md) (`e9aa13a`), [opposition](opposition-refinement-2026-12-27.md) (`dec818f`), [drafting](draft-calibration-2026-12-27.md) (`73de818`), [history](history-refinement-2026-12-27.md) (`d4809f4`) and [interface](interface-refinement-2026-12-27.md) (`7287f93`).
Each branch has a separate merge commit.
The shared content file combined the two historical notes for rating history and notable games with the board and report labels.

Goh’s [annotations to Li Chao versus Goh](https://chessbase.in/news/How-Kevin-Goh-Wei-Ming-became-a-Grandmaster) describe Li’s reputation for attacking play before the first move.
Li keeps the attacking trait.
The [2013 federation roster, page 5](https://ruchess.ru/ratings/candidates_2013.pdf#page=5) supports 28 June 1983 for Jakovenko.
Spassky’s first official 2690 is dated July 1971, Nakamura’s interview reference now points to printed page 137 and Blübaum’s record explains the Grand Swiss tiebreak.
The [evidence for Reshevsky](https://www.chesshistory.com/winter/extra/reshevsky1.html) leaves his birthday unresolved, so his record omits the date and age.
The [citation ledger](history-citation-ledger-2026-12-27.md) covers 116 profiles, 232 achievements and twelve games.
The earlier review still covers the approved long narratives.
Ten namesake groups and four ambiguous ID cases retain their earlier treatment, including Perry and Hesketh.

## Review of the shared fixture

The combined capture at `f9bd682` matched all 103 expected observations after applying the two workers’ independently recorded differences to a copy of the original expectations.
Only then was the fixture regenerated in `5e8eb73`.
The other 91 digests and the assertions are unchanged.
Each line gives the old and new SHA-256 prefixes.

| Observation | Before → after | Reason |
| --- | --- | --- |
| Career sources | `5983ad9fb4` → `bdc940b854` | Li’s source assessment and Nakamura’s page number. All fixed traits retained. |
| Trait guide | `3e83410608` → `e2d8c19daa` | The guide displays those same two source notes. |
| Classic comparison | `2c13757d75` → `eb13a5d848` | Shorter best-pick label and Matchups disclosures for the detailed estimates and profile arithmetic. |
| Expert draft | `8a27e2eb25` → `5a154ff56b` | Remove explicit list ranks and rating data on offer and draft-slot biography links. |
| Expert comparison | `dd721f5270` → `ba89c427ee` | Apply the same omissions to comparison cards with the new disclosures. |
| Tournament before round one | `3bf51778c1` → `10d6f504af` | Spoken board numbers and reserve label in the squad list. |
| Match preparation | `e6e8270b60` → `6b8484fa8b` | Four choices with colours and opponents precede the forecasts. Stable disclosure IDs retain open comparisons. |
| Active match | `807256b8bf` → `bb4d1c0d6a` | Spoken positions and explicit side labels for the two players. |
| Active standings | `ab26f63d28` → `7670105b6b` | The same squad list appears with standings. |
| Results | `1c6cab1744` → `9c2f13532a` | Round links and player scores precede the review, with the updated match and squad markup. |
| Archived match | `1f3c3bf70d` → `6b385b5b54` | The shared match report supplies player-side labels. |
| Archived story | `a246c750cf` → `b0d6683f27` | Archived round links and player scores use the same reading order as live results. |

## Outcomes on the original seeds

The integration reran both [full matrices](../docs/refinement-pass-plan.md#reproduction-and-acceptance) on Node 26.7.0 with six workers per audit.
Every value in the difficulty, draft and supplementary reports matched the control apart from six module hashes.
These were the two content modules, the shared profile reference, the board probability cache, fixtures and tournament preparation.
Both complete comparison JSON files were byte-identical to main’s self-comparisons.
The original assertions, controls, seed offsets and acceptance limits stayed in place.

### Perfect runs

Each figure before the pooled column counts perfect tournaments out of 1,000 exceptional squads.
Brackets give Wilson 95% intervals in percent.
Each field also had 200 ordinary squads per set.
The assignment hashes began `6f3a6679` and `72ce4c6c` on both trees.
There was no change to the selected cohorts or to any of the 14,400 recorded tournament scores.

| Field | Perfect at 0 [95% CI] | Perfect at 20000 [95% CI] | Pooled % [95% CI] | Target % | Exceptional mean wins, 0 / 20000 | Ordinary mean wins, 0 / 20000 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Swiss Normal | 58 [4.51–7.42] | 59 [4.60–7.54] | 5.85 [4.90–6.97] | 5–10 | 8.652 / 8.677 | 7.855 / 7.835 |
| Swiss Master | 11 [0.62–1.96] | 13 [0.76–2.21] | 1.20 [0.81–1.78] | 1–3 | 7.604 / 7.626 | 6.785 / 6.715 |
| Swiss Grandmaster | 4 [0.16–1.02] | 1 [0.02–0.56] | 0.25 [0.11–0.58] | 0–0.5 | 6.761 / 6.808 | 5.935 / 5.940 |
| Round robin Normal | 54 [4.16–6.98] | 62 [4.87–7.87] | 5.80 [4.86–6.91] | 5–10 | 8.547 / 8.578 | 7.605 / 7.425 |
| Round robin Master | 11 [0.62–1.96] | 10 [0.54–1.83] | 1.05 [0.69–1.60] | 1–3 | 7.346 / 7.386 | 6.065 / 6.050 |
| Round robin Grandmaster | 2 [0.05–0.73] | 2 [0.05–0.73] | 0.20 [0.08–0.51] | 0–0.5 | 5.780 / 5.874 | 4.550 / 4.635 |

Ordinary drift was zero against the ±0.35 win limit.
In both formats, wins decreased with difficulty for each cohort and seed set.
All twelve point estimates passed, as did the six pooled estimates.
Every pooled interval crosses a band edge.
Round-robin Master recorded just one more perfect run than the minimum 20 in 2,000.

### Draft failures retained

| Unchanged check | Offset 0 | Offset 4096 |
| --- | ---: | ---: |
| Profile picks below the highest eligible game rating, target 6–35% | 67/1,280 (5.23%) | 69/1,280 (5.39%) |
| Profile over game rating, paired match points [95%] | +0.023 [−0.039, +0.086] | −0.014 [−0.082, +0.054] |
| Coverage over game rating, paired match points [95%] | +0.040 [−0.011, +0.092] | −0.014 [−0.075, +0.048] |
| Worst field for the leading policy, floor −0.15 | 0.000 | −0.176 |

Both comparisons exit 1, with two failures on the first set and three on confirmation.
The lower-rated pick share is below 6% twice.
Coverage leads on both sets but fails the required gain of at least +0.05 with a positive interval twice.
On confirmation it leads Profile by less than a thousandth (−0.01367 versus −0.01432) and misses the Swiss Master floor.
Profile’s worst field is −0.086.
Both policies remain below the +0.60 upper limit.
The workflow does not run this standalone comparator.

The draft assignment hashes begin `f55987f6` and `f07a5009`.
With the integrated picker isolated on the foundation engine, all 2,560 picks matched Profile.
The paired change was 0 [0, 0] on each set.
Quick Draft chose a joint or outright game-rating leader 94.69% of the time.
The 512 paired six-field means give +0.0046 [−0.0415, +0.0506] match points over game rating.
The +0.107 advantage over historical source rating includes the effect of era balancing.

The [drafting experiment](draft-calibration-2026-12-27.md) found 10.25 starts for the highest-rated player and 6.10 for the fifth under automatic rotation, against nine assumed for each.
Rotation captured 30.4% of the gain from the average order to the best board-score order on those fixtures.
That measure also includes colours and opponents, so it cannot directly replace the estimate’s condition-placement weight.
No drafting improvement is claimed.

### Registration, rotation and preview

The two new runs of `audit-opposition.mjs` matched the independent [opposition audit](opposition-refinement-2026-12-27.md) byte for byte.
It reconstructed 72,000 registrations from SQL, checking all five members, source membership, duplicates, ordering and federation limits.
The 288 traced tournaments covered 8,640 opposing teams and 95,040 AI reserve decisions.
The audit checked pairings, colours, scores, tiebreaks, load changes and the legal alternatives under identical readiness.
Ten fifth players never started.
Board one carried the largest average fatigue penalty in each field.
The three-round planner remains in use after the two-round experiment lost match points in all twelve comparisons.
Forecast sums describe the Swiss path actually played.

A preview still pairs every team.
It now prepares board projections for just the two teams involved.
The integrated timings below come from ten alternating pairs per difficulty after two warm-ups, with 30 pairs per format on Node 26.7.0.
All paired digests matched for every full preview, recommendation and completed game.
Host load moved from 24.96 to 21.31.
The preview and recommendation timings cover the engine work for one operation, excluding browser rendering.

| Operation | Swiss CPU, ms | Swiss wall, ms | Round robin CPU, ms | Round robin wall, ms |
| --- | ---: | ---: | ---: | ---: |
| Round-six preview | 22.06 → 1.51 | 21.61 → 1.50 | 3.46 → 0.78 | 3.44 → 0.76 |
| Reserve advice | 17.59 → 1.44 | 17.21 → 1.43 | 3.04 → 0.71 | 2.90 → 0.69 |
| Quick Sim from a completed draft | 202.84 → 182.34 | 197.26 → 170.55 | 37.00 → 33.38 | 29.65 → 28.65 |

## Save and replay checks

The catalogue release remains `92effab596514e112d7e27b169b0e3b18d99d8aa22d6baca08cc2c78182f97be`.
The rules fingerprint remains `career-traits-7/squad-profiles-4/olympiad-9/competitive-draft-2/era-balanced-1`.
Opponent policy `historical-fields-3`, save version 4, independent report version 1 and ranked version 1 are unchanged.
There is no new migration or ranked retirement.
The existing policy-2 ranked ticket restriction still applies.

The probe’s SHA-256 was `1e1c0b25b2d65f74e4ed0ecf7305a8fbdfc682c02733f38d761f8a44db0dd462`.
On both Node 22.24.0 and 26.7.0, the rules guard and independent ranked reference matched.
All 72 probe saves and eight named saves restored byte for byte, including manual rotations, completed reports and a live ranked ticket.
Replaying the tournaments and the ticket passed with the existing cross-V8 allowance for floating-point roundoff.
The separate carry-forward diagnostic also found zero invalid saves and zero replay differences.

## Performance and screen checks

We alternated the foundation and integrated builds twice on the same machine.
Each version contributed 30 Node samples per format, 18 local workerd replays and 160 browser samples per screen.
Each cell shows median / 90th percentile in milliseconds, control → integration.
Engine load at the start of the four runs was 18.56, 11.40, 7.42 and 13.99.
Browser load at the start was 15.03, 9.04, 10.06 and 11.91.
The shared machine had other work in progress.
The paired single-operation measurements above give stronger evidence for a preview speedup than these separate runs give for a general speedup.

| Node operation | Swiss CPU | Round robin CPU | Swiss wall | Round robin wall |
| --- | ---: | ---: | ---: | ---: |
| Quick Sim from a new draft | 149.12 / 222.18 → 119.22 / 150.66 | 44.56 / 63.86 → 33.88 / 61.80 | 118.78 / 199.63 → 101.59 / 131.16 | 32.58 / 55.38 → 27.13 / 46.86 |
| Ranked replay | 118.74 / 203.75 → 105.74 / 171.12 | 25.81 / 49.04 → 28.89 / 44.70 | 100.95 / 165.03 → 90.57 / 139.32 | 22.90 / 50.12 → 24.45 / 42.84 |
| Restore | 119.40 / 181.96 → 104.23 / 152.02 | 23.94 / 44.36 → 23.94 / 36.89 | 100.25 / 171.92 → 91.85 / 127.44 | 20.18 / 38.88 → 20.69 / 34.14 |

Swiss median stringify / parse wall time went from 7.58 / 7.62 to 8.73 / 9.38 ms.
Round-robin ranked replay was also slower at the median.
All six game digests, ranked digests and byte counts matched the original measurements on every pass.
Swiss saves still took 2,296,564–2,408,330 characters (2,305,326–2,416,620 UTF-8 bytes).
Round robin took 619,996–627,269 characters (621,788–629,186 bytes).
About 95% of the JSON is board data.
Changing the representation would require a separate compatibility decision.

All nine Swiss scenarios in each local workerd pass returned the original scores and places.
Process CPU moved from 270 / 480 to 190 / 450 ms, sampled active time from 141.13 / 290.58 to 107.77 / 199.71 and wall time from 147.04 / 293.93 to 110.51 / 207.36.
The unchanged harness constructs an archive report.
The [separate scoring benchmark](reliability-refinement-2026-12-27.md#ranked-publication) measured the production code that now reads the replayed standings directly, from 2.42 to 0.06 ms median after replay.
Local samples cannot establish production cost.

| Browser screen | Render and layout | Through save flush | Changed write | Unchanged check |
| --- | ---: | ---: | ---: | ---: |
| Offer | 14.45 / 24.50 → 6.70 / 15.80 | 19.70 / 35.70 → 6.90 / 16.10 | 0.50 / 1.60 → 3.20 / 7.30 | 0.40 / 1.20 → 0.10 / 0.10 |
| Round five | 26.80 / 34.00 → 13.25 / 22.70 | 45.45 / 62.20 → 14.00 / 24.10 | 14.15 / 18.80 → 19.30 / 26.90 | 2.90 / 6.80 → 0.90 / 1.90 |
| Results | 45.30 / 53.70 → 20.75 / 36.40 | 77.15 / 98.30 → 22.40 / 38.90 | 23.70 / 35.40 → 29.40 / 43.30 | 5.50 / 13.20 → 2.00 / 3.40 |

Unchanged checks avoid a write lock after earlier local writes finish.
They still read the stored base to detect a competing tab.
Changed writes remained locked and took longer in all three measurements.
Through-flush times include scheduling and layout.
The last two columns use a separate key and exclude rendering.

### Screen comparisons

All 64 before/after pairs used the frozen USA 1972 offer, seed 20261225 and the same saved lengths, screen, round, viewport and theme.
The [interface measurements](interface-refinement-2026-12-27.md#measured-scroll) reproduced across the four sizes.
At 320px, comparison content fell from 4,196 to 2,486 CSS pixels.
The minimum scroll to the fifth comparison pick fell from 3,004 to 1,327, board four from 6,148 to 1,671 and the first results round link from 1,187 to 495.
The reserve selector and Play round were already visible.
The full match sheet still takes 8,768 pixels in a 610-pixel window, over fourteen screens.
Reading detailed candidate notes now takes one disclosure per player.

There was no horizontal page or active-dialog overflow in the additional 52 states at 320, 390, 820 and 1440 pixels in both themes.
This inventory includes loading, retry, unavailable leaderboard, import errors and previews as well as play and reference screens.
The Expert offer and comparison checks covered the DOM and the accessibility tree.
The five editions stay in their established order and deliberate visits to a historical record still show source information.

## Browser play and releases

Using the controls in headless Chromium, three full games included five manual picks, a reserve swap, a board swap, specialist orders, planner advice and eleven individual round decisions.
All three restored the offer, the fifth round and the final result byte for byte.
Reloading after just one board of the sixth reveal recovered the saved result with all four boards.
The final reveal kept standings hidden until the last board.
Each completed game produced one archived report with eleven rounds and one Career entry.
Opening either record left the active game intact.

| Game | Seed | Place | Match points |
| --- | ---: | ---: | ---: |
| Expert Normal Swiss | 3076712439 | 4/50 | 15 |
| Classic Master round robin | 3076732393 | 5/12 | 14 |
| Classic Grandmaster Swiss | 3076752848 | 25/50 | 11 |

The first attempt at this additional check matched both Career buttons.
The driver selected the header button by its exact accessible name for the complete run.
No app change was necessary.
An additional six cases compared Quick Sim with Quick Draft and automatic rotation on identical inputs from seed 20261225.
All matched, validated and left the original draft unchanged.

The repository browser suites used Playwright Core 1.64.1 with matching Chrome for Testing 156 and an isolated headless DevTools session.
The frozen capture recipe and the three manual games used system Chromium 155.
Only one browser ran at a time.

- SQL preview passed the main, improvements, leaderboard, reveal, difficulty, replay, player record, offline and archived comparison suites.
- The Pages preview at `/11-0-0/` passed the static suite, all five CI offline variants, run comparison and the complete offline tournament.
- Cloudflare root passed the static, complete browser and offline suites. Local Wrangler verified response headers and recovery from a nested 404.
- The checks covered relative assets, absence of backend routes on static hosts, catalogue failure and retry, real fonts, keyboard focus, reduced motion, contrast samples, long team names, portable import, storage failures and stale tabs.
- The local ranked browser flow dropped an accepted response and recovered the result with a status read after one submission. This also passed after finishing offline and reconnecting. The browser tests used synthetic sign-in responses and the real leaderboard API backed by local SQLite.

The local Worker/D1 test passed after `npm --prefix backend ci`.
Pages, Cloudflare, the Direct Upload ZIP and hosted Sites built locally on Node 22.
Both default static catalogue files had SHA-256 `9adb24d13633b05e20751ccf80244726aa58c8b7a1902e7ddfc9cff257114af9`.
The hosted build left maintained browser files untouched.
The existing Vinext build emitted source-map and bundling warnings.
There was no deployment or service provisioning.
Hosting costs, operational controls and public launch remain separate [owner decisions](../docs/leaderboard-deployment-checklist.md).
