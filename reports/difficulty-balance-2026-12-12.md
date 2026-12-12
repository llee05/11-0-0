# Difficulty balance · 12 December 2026

All six observed perfect-run rates meet the requested bands. Confidence intervals show sampling uncertainty, particularly for the rare Grandmaster results. These are fictional game-balance measurements, not historical strength estimates.

| Format | Difficulty | 11–0–0 / n | Rate | Wilson 95% interval | Target |
| --- | --- | ---: | ---: | ---: | ---: |
| Modern Swiss | Normal | 55 / 1000 | 5.5% | 4.25–7.09% | 5–10% |
| Modern Swiss | Master | 20 / 1000 | 2.0% | 1.30–3.07% | 1–3% |
| Modern Swiss | Grandmaster | 3 / 1000 | 0.3% | 0.10–0.88% | <0.5% |
| Early round robin | Normal | 72 / 1000 | 7.2% | 5.76–8.97% | 5–10% |
| Early round robin | Master | 16 / 1000 | 1.6% | 0.99–2.58% | 1–3% |
| Early round robin | Grandmaster | 1 / 1000 | 0.1% | 0.02–0.56% | <0.5% |

## Cohort and simulation

“Exceptional” means the top 10% of 10,000 seeded Quick Draft squads, ranked **before any tournament** by the mean existing `draftValue` of all five assigned players. Ties use the draft index. There are no rerolls, hand-picked players or custom profiles. The threshold is 0.654356325769 in the shared neutral board-score estimate. For each frozen field selection, every exceptional squad is tested once, using the same starting traits/profiles and paired tournament seeds across difficulties and formats. Quick Sim uses the existing reserve planner.

Draft seed: `(0x44524146 + index * 997) >>> 0`. Tournament seed: `(0x544f5552 + trial * 1009) >>> 0`. Offset is zero. The raw reports retain all 1,000 selected indices and the identical assignment hash `9244bf722667a93879b8a66901a53c04fde598acd7f00ae77f1b2891bc4487ae`. Ordinary-draft distributions below use the first 200 draft indices, without exceptional filtering.

Catalogue: `6ca89d23a277f6b2c28ff9a82e2e4933913fd185917e719d0af49ebbfdffad40`. Rules: `career-traits-6/squad-profiles-4/olympiad-8/competitive-draft-1/era-balanced-1`. Node: `v26.7.0`. The script freezes and hashes the complete engine module graph before drafting or starting workers. It does not change ratings, traits, profiles, draws, fatigue, form, colours, pairings or reserve planning.

## Opponent selection

All fields use complete source top fives from FIDE/OlimpBase lists and affiliation-audited Chessmetrics country snapshots. The 3,101 country-year opponent lists are independent of the 2700 draft cutoff; the 281 draft offers remain unchanged. Legends never enter national fields. Source ratings, dates, citations and checksums are retained.

- **Normal:** seeded sampling weighted by four-board era-balanced mean. A 20-point rise doubles selection weight in Swiss; round robin uses 22 points. One edition per federation, with no person repeated among opponents.
- **Master:** strongest complete single-year top fives by unrounded era-balanced four-board total, registering stronger rosters first and excluding already registered people. Swiss allows two editions per federation; round robin allows one.
- **Grandmaster:** existing best-observed era-balanced A/B allocation, now over the complete opponent pool. The strongest 49 enter Swiss; the strongest eleven enter round robin. These are best-observed editions in sampled lists.

## Selection tuning and provenance

The [frozen baseline](difficulty-audit-2026-12-12-baseline.json) ran 7,200 tournaments at `a5913397744cba27c892ba0fd86c7cb4932b2c92`, under `historical-fields-1`. Its Swiss rates were 5.5%, 2.0% and 0.3%; Grandmaster round robin was 0.1%. Normal and Master round robin were 4.9% and 0.3%.

Only those two round-robin selections changed in `historical-fields-2`: Normal’s weight scale moved from 20 to 22, and Master’s federation limit moved from two to one. The [paired round-robin rerun](difficulty-audit-2026-12-12-round-robin.json) ran 2,400 tournaments on the same squads and seeds, giving 7.2% and 1.6%. The other four fields retain the same registration; unit tests compare both policies and preserve previous-policy saves. The [combined final results](difficulty-balance-2026-12-12.json) identify each row’s raw audit. Both raw files include their module hashes and confidence intervals. All selected cohort members remain in the reported results.

## Ordinary Quick Draft distributions

Each row contains 200 tournaments. Counts are match wins, from zero through eleven; the other matches can be drawn or lost.

| Format | Difficulty | Mean wins | Counts for 0, 1, …, 11 wins |
| --- | --- | ---: | --- |
| Modern Swiss | Normal | 7.71 | 0, 0, 0, 2, 0, 6, 26, 57, 54, 34, 18, 3 |
| Modern Swiss | Master | 6.91 | 0, 0, 0, 2, 4, 27, 48, 49, 47, 16, 4, 3 |
| Modern Swiss | Grandmaster | 6.00 | 0, 0, 0, 4, 25, 49, 55, 41, 15, 5, 6, 0 |
| Early round robin | Normal | 7.61 | 0, 0, 0, 3, 6, 14, 27, 40, 45, 37, 24, 4 |
| Early round robin | Master | 6.10 | 0, 1, 5, 14, 17, 31, 46, 44, 26, 9, 6, 1 |
| Early round robin | Grandmaster | 4.50 | 1, 3, 22, 28, 45, 52, 24, 15, 9, 1, 0, 0 |

## Reproduce

Run the current policy for all six fields:

```bash
node scripts/audit-difficulties.mjs --pool 10000 --runs 1000 --overall 200 --workers 4 --output /tmp/difficulty-audit.json
```

This runs 7,200 complete tournaments. `--formats`, `--difficulties` and `--offset` support focused or fresh cohorts. The recorded baseline used eight workers; the round-robin rerun used four with `--formats round-robin --difficulties normal,master`. Worker count does not change results.

Existing tournaments keep their registered selection policy and opponents. Pre-difficulty saves and reports count as Grandmaster; v1 browser records remain intact while new records use v2 keys. Daily challenges are one Modern Swiss challenge per UTC date and difficulty; the original Grandmaster seed stream and recorded results remain valid.
