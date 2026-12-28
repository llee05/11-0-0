# Draft and tournament interface · 27 December 2026

The Expert offer and comparison exposed the source-list rank of every candidate. The regression reproduced ranks 1 through 5 on a seeded Expert offer. Both views now omit the rank, rating-derived pick estimates and ratings embedded in biography buttons. A deliberate visit to the historical reference still opens the full player record. The Classic and Expert views preserve the five edition IDs, order, eligibility and trait/profile assignments.

This pass starts from the [merged polish work](https://github.com/llee05/11-0-0/pull/29) at `305ed933` with the measurement plan at `dc3bae4`. The tested interface commits are `619952f`, `5eb724c` and `140da84`. Code changes are confined to the browser presentation, its content and its tests.

## Reading and choosing

- Phone comparisons line up two candidates. Each card shows the player's rating and squad estimate in Classic, then trait, style, starting form, stamina and consistency. The Matchups disclosure holds ability arithmetic, workload and daily swing. Comparing the principal values side by side takes no extra tap. Reading the detailed notes takes one tap per candidate. The fifth card in the main offer uses the width of both columns.
- The match sheet groups the four native starter selectors and their move buttons. Each board names the opponent, the player's piece colour and the condition. Board alternatives remain attached to that choice. All four forecasts follow, with labelled win/draw/loss odds and the full calculations visible. An open reserve or board comparison stays open after changing the lineup, saving one reopen per expanded comparison. The reserve selector stays separate.
- On phones, both players in a reported game occupy the same row, with explicit side labels. This brings the compact standings closer to the score. Full standings allow more room for team names. The reserve has its own rule in the squad list and the board positions have spoken names. In reveals the last board reported gains an ink mark while boards remain pending. In live and archived results, round links and player scores precede the longer review.

## Measured scroll

Headless Chromium 155, Node 26.7.0. The coordinator's frozen Classic Normal Swiss selection uses seed 20261225, the USA 1972 offer and the round-five lineup. The selection file's SHA256 is `7c1e51e8fa69c0e76ffc95db9333dabcbf935bc13926d0604c74e995ef8396b3`. The original capture recipe and release probes stayed fixed.

Each pair below is main → candidate in CSS pixels. Page and dialog content heights matched between light and dark. All 64 screenshot pairs matched screen, viewport, theme, round and saved character count. All had zero horizontal document overflow.

| View | 320 × 640 | 390 × 844 | 820 × 1180 | 1440 × 1000 |
| --- | ---: | ---: | ---: | ---: |
| Offer | 2407 → 2302 | 2206 → 2083 | 1833 → 1833 | 1331 → 1331 |
| Comparison dialog | 4196 → 2486 | 3688 → 2117 | 1935 → 1343 | 1056 → 770 |
| Round-five squad and report | 5594 → 4959 | 5193 → 4462 | 3772 → 3517 | 2553 → 2553 |
| Match sheet dialog | 9048 → 8768 | 7803 → 7616 | 4734 → 4333 | 4589 → 4202 |
| Full standings | 5783 → 5733 | 4757 → 4707 | 4817 → 4561 | 3690 → 3690 |
| Two boards revealed | 908 → 908 | 844 → 844 | 1180 → 1180 | 1000 → 1000 |
| Final results | 7181 → 6599 | 6629 → 5911 | 4579 → 4323 | 3240 → 3240 |
| Result card dialog | 746 → 746 | 747 → 747 | 1123 → 1123 | 1004 → 1004 |

The following distances are the minimum scroll needed to bring the bottom of the control or row into view, starting at the top of the light page or dialog. Zero means it was already visible.

| Target | 320 | 390 | 820 | 1440 |
| --- | ---: | ---: | ---: | ---: |
| First offer pick | 185 → 185 | 0 → 0 | 0 → 0 | 0 → 0 |
| Fifth offer pick | 942 → 837 | 561 → 439 | 0 → 0 | 0 → 0 |
| First comparison pick | 195 → 139 | 0 → 0 | 0 → 0 | 0 → 0 |
| Fifth comparison pick | 3004 → 1327 | 2397 → 833 | 501 → 0 | 0 → 0 |
| Board one selector from Match sheet | 1080 → 1049 | 681 → 650 | 0 → 0 | 125 → 92 |
| Board four selector from Match sheet | 6148 → 1671 | 5019 → 1240 | 2541 → 146 | 2599 → 273 |
| Own team in compact standings | 3072 → 2487 | 2559 → 1877 | 1124 → 1124 | 1145 → 1145 |
| First round link in final results | 1187 → 495 | 903 → 256 | 11 → 0 | 28 → 0 |

The reserve and Play round controls were already visible in every initial sheet. The full sheet at 320px still occupies over fourteen dialog heights. Inspecting every forecast requires substantial scrolling. The previous placement of selectors inside the arithmetic was dropped because it made later lineup changes expensive to reach.

## Verification

- `npm run check` and the five focused Node suites passed (47 tests). Commands used `node --test --test-concurrency=1` with `tests/{draft-markup,match-reveal,result-card,tournament-story,run-comparison}.test.mjs`.
- Headless browser checks covered Classic and Expert, including DOM markup, Chromium's accessibility tree and actual persisted picks. The improvements, replay, reveal, difficulties, player-records and run-comparison suites passed online. The replay and reveal checks also exercised offline reloads on the local root preview. The full static subpath suite and build matrix belong to integration.
- A separate inventory exercised 52 screen states at all four sizes in both themes (416 observations). It included catalogue loading/retry, rerolls, a disabled duplicate, reference and biography tabs, lineup alternatives, long archived team names, records, sharing fallback, a malformed backup, import preview and the local unconfigured leaderboard. The document and active dialog fit at every size. This covers layout and scoped interactions. Production service behaviour was outside this UI test.
- Eighty frozen saves restored unchanged, including the ranked ticket. The ruleset guard, ranked replay reference and carry-forward diagnostic matched. No simulation, catalogue, report format or ranked identity changes are required.
- The frozen characterization suite fails on the first intentionally changed Classic comparison snapshot. A separate inspection compared all 103 named outputs. All 10 differences are presentation markup: Classic comparison, Expert draft and comparison, tournament before round one, match preparation, active report and standings, results, archived match and archived story. The 93 other hashes match. The integration owner should regenerate the reviewed markup observations after merging the worker branches. The original fixture and assertions remain intact.
- A manual Expert Normal Swiss run finished 10th of 50 with 13 match points (tournament seed 3054107676). A manual Classic Master round robin finished fifth of 12 with 12 (3054122293). Both used five manual picks, a reserve substitution, a board swap and eleven individual plays. The outstanding first offer, round five and the completed game survived reload byte-for-byte. The final reveal advanced one board at a time and each completed archive contained all eleven reports.
- The existing focused keyboard, contrast and font probes passed, including both palettes, the first-screen draw control, opening Matchups with Enter, retained focus, the five offer controls and the catalogue flag glyphs. Chromium reported Barlow Semi Condensed painting the names in both manual runs.

## Browser timings

The original screenshot recipe measured slower absolute times under concurrent load. Its median render plus forced layout moved from 6.50 to 20.25 ms for the offer, 10.20 to 31.30 ms for the live squad and 17.20 to 49.65 ms for results. The cumulative medians through save flush moved from 8.45 to 31.60, 20.05 to 55.95 and 31.85 to 88.50 ms respectively.

A second measurement used one headless Chromium process, two isolated contexts, the same fixture and the original timing function. The control context received the original changed browser files directly from the local coordinator Git tree. Each version had three warm-ups and ten measured samples per screen, viewport and theme, for 80 samples per screen per version. The first version alternated at each screen/size/theme combination. The host one-minute load moved from 8.57 to 7.66.

| Screen | Render and layout, main → candidate, ms | Through save flush, main → candidate, ms |
| --- | ---: | ---: |
| Offer | 8.80 → 8.45 | 10.85 → 11.10 |
| Round-five squad | 15.40 → 14.75 | 24.25 → 24.10 |
| Results | 18.70 → 18.75 | 30.75 → 28.80 |

The paired measurements give mixed, small differences. They support no general speedup claim. The improvements above concern navigation and layout.

## Reproduction and handoff

Use the plan's immutable before directory. From the worktree, serve the local app on port 48734 and run `node "$BEFORE/capture.mjs" 48734 "$OUT/after"`. The interface evidence folder beside the coordinator's before directory contains the before and after screenshots, measurements, inventory and manual results. Its recipes directory contains the action-distance and inventory drivers with the frozen selection. Run either driver as `node "$OUT/recipes/actions.mjs" 48734 "$OUT/after"` or `node "$OUT/recipes/inventory.mjs" 48734 "$OUT/after"`. The original and alternate timing samples and the exact characterization hashes are retained there too.

Integration owns the combined characterization update, full test suite, full browser QA, production builds and GitHub Actions. Recheck the layout if another change lengthens the displayed estimate or planning text.
