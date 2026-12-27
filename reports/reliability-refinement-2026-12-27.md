# Save, replay and leaderboard measurements, 27 December 2026

The six completed guard games and six ranked transcripts produced the original JSON digests in both candidate passes. Save version 4, catalogue, ranked identity, decision limits, scoring and report formats are unchanged. The comparison uses main `305ed93`, the coordinator’s measurement scripts at `dc3bae4`, and candidate runtime `a0bb4a6`. The worker branch started from merge `c449fc5`. Measurements used Node 26.7.0 and Chromium 155 on loopback.

## Browser storage and recovery

An unchanged active-save write waits for earlier local writes, reads the stored base to detect a competing tab, and finishes without acquiring a Web Lock. Actual writes still run the conflict check inside the shared lock. In-place edits still pass through the normal JSON serializer.

Quota recovery preserves edits made while gzip runs. Compression retains a leading byte-order mark. A malformed backup containing an unpaired surrogate stays as the original string because UTF-8 conversion would lose a code unit. A second import selection supersedes a slower earlier read. Offline update activation checks the current game against the bytes actually saved before allowing a reload.

Each entry gives the median and 90th percentile in milliseconds. The coordinator and each A or B pass contain 80 browser samples per screen across all four widths and both themes. A1 and A2 ran the foundation, B1 and B2 ran the candidate. The same frozen selection drove all 64 screenshots per pass.

| Browser observation | Coordinator | A1 | B1 | A2 | B2 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Draft, render + layout | 6.5 / 7.6 | 21.4 / 26.3 | 18.5 / 23.8 | 21.7 / 26.8 | 20.6 / 25.9 |
| Draft, through flush | 8.4 / 9.9 | 31.3 / 37.4 | 18.9 / 24.1 | 30.3 / 43.4 | 20.9 / 26.2 |
| Draft, changed write | 0.3 / 0.5 | 0.9 / 2.1 | 7.6 / 11.7 | 0.8 / 3.0 | 8.6 / 14.2 |
| Draft, unchanged write | 0.2 / 0.3 | 0.6 / 1.4 | 0.1 / 0.1 | 0.7 / 1.9 | 0.1 / 0.1 |
| Squad, render + layout | 10.2 / 12.5 | 32.5 / 41.6 | 29.5 / 40.4 | 31.2 / 51.5 | 31.1 / 38.0 |
| Squad, through flush | 20.1 / 22.8 | 60.5 / 75.1 | 30.8 / 42.2 | 55.6 / 93.7 | 32.6 / 40.3 |
| Squad, changed write | 6.3 / 11.9 | 15.8 / 26.1 | 35.8 / 55.8 | 16.9 / 28.5 | 38.4 / 53.0 |
| Squad, unchanged write | 1.2 / 1.9 | 3.8 / 7.8 | 1.6 / 3.5 | 3.8 / 9.1 | 1.8 / 4.1 |
| Results, render + layout | 17.2 / 30.1 | 50.5 / 64.4 | 46.6 / 59.8 | 48.2 / 79.9 | 46.6 / 60.0 |
| Results, through flush | 31.9 / 48.1 | 88.4 / 110.4 | 49.9 / 64.0 | 85.2 / 138.7 | 50.0 / 64.6 |
| Results, changed write | 13.9 / 18.6 | 26.0 / 34.3 | 57.1 / 77.7 | 25.9 / 42.7 | 57.8 / 81.0 |
| Results, unchanged write | 2.6 / 5.6 | 6.4 / 12.1 | 3.2 / 6.3 | 5.8 / 15.3 | 4.0 / 6.5 |

The render-to-flush interval fell on all three screens in both repetitions. The separate changed-write measurement got slower. The recipe starts that write immediately after the render’s flush, so moving the Web Lock changes its scheduling relative to the browser’s other work. In an additional alternating test with no render, 40 result writes per version had median times of 33.85 ms on main and 38.70 ms on the candidate. Repeated identical values took 22.50 and 4.25 ms. The measured benefit applies to read-only saves.

The frozen completed Swiss example contains 2,237,254 JSON characters and 2,245,795 UTF-8 bytes. Its 1,100 boards account for 2,110,334 characters. Their 2,200 player-source objects contain just 27 distinct serialized values. Repetitions after the first occurrence account for 703,615 characters before any reference overhead. Across the six benchmark games the Swiss range remains 2,296,564–2,408,330 characters (2,305,326–2,416,620 bytes), and round robin remains 619,996–627,269 characters (621,788–629,186 bytes).

General renders still serialize the game. Skipping serialization on root-object identity can lose in-place edits. An ordered structural comparison against a second snapshot on the frozen completion took 10.19 ms at the median against 7.51 ms for stringify and exact string comparison over 30 measured pairs. It also retained a second copy. The browser continues to use ordinary JSON serialization and compresses preserved backups under quota pressure.

## Simulation and replay

The board forecast caches the two rating-curve values that depend only on the colour-adjusted rating gap, for quarter-point gaps within ±1,024. Other inputs use the existing formulas. Draw adjustments and fresh result objects remain per call. The two bounded Float64 buffers total 131,088 bytes. Across 24 alternating repetitions of 40 passes over the frozen 1,100 boards, forecast wall time fell from 5.99 to 4.21 ms per 44,000 calls. Each individual probability matched the frozen observations.

An additional in-process comparison alternated the two implementations for each ranked transcript. After two warm-ups there were 18 samples per format and version. Every whole replay matched byte for byte. Swiss median wall/process CPU changed from 169.72/189.38 ms to 167.48/181.82 ms. Round robin changed from 47.58/48.99 ms to 45.99/46.92 ms.

| Engine wall time, median / p90 ms | Coordinator | A1 | B1 | A2 | B2 |
| --- | ---: | ---: | ---: | ---: | ---: |
| swiss quickSim | 70.0 / 85.2 | 93.5 / 148.2 | 154.1 / 227.4 | 243.5 / 309.1 | 140.6 / 180.9 |
| swiss rankedReplay | 54.6 / 75.9 | 87.2 / 130.8 | 119.6 / 145.1 | 180.2 / 295.6 | 117.9 / 170.9 |
| swiss restore | 52.5 / 70.1 | 68.3 / 128.5 | 122.2 / 152.2 | 167.9 / 205.5 | 112.1 / 147.7 |
| round-robin quickSim | 18.2 / 24.5 | 26.3 / 49.7 | 38.8 / 67.9 | 59.1 / 92.8 | 43.1 / 68.9 |
| round-robin rankedReplay | 14.4 / 19.4 | 24.2 / 41.7 | 38.3 / 58.2 | 51.8 / 77.8 | 32.6 / 50.8 |
| round-robin restore | 12.1 / 16.9 | 21.7 / 40.1 | 23.0 / 45.9 | 38.2 / 50.6 | 27.2 / 36.9 |
| One-minute load at start / end | 3.23 / 3.05 | 2.68 / 3.27 | 19.12 / 17.02 | 13.95 / 16.61 | 17.42 / 17.41 |

Each engine pass has 15 timings per format, one warm-up and five observations per guard game. CPU, wall, tails, seeds, save digests and report sizes are in the evidence files. The whole-engine measurements varied with load and compilation. The isolated forecast result and same-process paired replays are more informative about the arithmetic change.

The baseline sampling profile counted 698 self samples in `planLineup` and 535 in its search. During repeated catalogue configuration, historical roster sorting repeatedly looked up top-four ratings. The sampled heap attributed about 6.8 MB to catalogue queries and 2.6 MB to SQLite row reads. Those values estimate retained allocations at exit. In four paired startup observations per version, main/candidate median in-memory database open and seed took 1,413/1,474 ms, SQL catalogue read 125/107 ms, and catalogue configuration 42/40 ms. The SQL, planner and roster-sorting implementations are the foundation versions. Any planner optimization should preserve the cold/warm reference for recommendations, forecasts and complete replay bytes.

## Ranked publication

The server reads all six score fields and finishing place from its replayed standings. Publication no longer builds, serializes and hashes a 114k–161k-character independent archive report to discard it. All six scores and ranks matched that report in 40 alternating measurements per guard field. Median post-replay scoring time fell from 2.42 ms to 0.06 ms.

After an uncertain submission, the browser reads the account-bound status. An accepted result needs one submission POST. An issued result can retry with the saved actions, and a rejected result keeps its terminal status. The existing duplicate response path remains available if two callers race.

| Local workerd, median / p90 ms | Coordinator | A1 | B1 | A2 | B2 |
| --- | ---: | ---: | ---: | ---: | ---: |
| workerdProcessCpuMs | 130.0 / 290.0 | 300.0 / 580.0 | 190.0 / 400.0 | 370.0 / 860.0 | 210.0 / 460.0 |
| sampledActiveMs | 60.8 / 116.0 | 217.9 / 264.2 | 113.2 / 152.9 | 248.9 / 637.6 | 118.7 / 166.1 |
| wallMs | 63.8 / 119.5 | 222.3 / 279.4 | 115.4 / 154.9 | 253.2 / 654.8 | 124.5 / 170.6 |

These nine-scenario runs used seeds 1729, 7411 and 90210 at each Swiss difficulty. The unchanged audit still constructs the independent report in its harness. The separate scoring experiment measures the server’s new standings-only step. Host load and profiling affect these local numbers. Production CPU and hosting cost remain unmeasured.

## Reproduction

Run `node scripts/benchmark-refinement.mjs`, `npm run audit:ranked -- /absolute/output.json`, and the coordinator’s `capture.mjs` against a local server in A/B/A/B order. Use the frozen selection and do not regenerate the baseline. The frozen probe SHA256 is `1e1c0b25b2d65f74e4ed0ecf7305a8fbdfc682c02733f38d761f8a44db0dd462`. Check it with both `scripts/verify-refinement-saves.mjs` and `scripts/audit-carry-forward.mjs`, including the registration and round-three map-order regressions. The independent replay reference and ruleset guard remain the original fixtures.

The local evidence package contains all raw timing rows, size breakdown, paired scoring and replay trials, browser dimensions and matched screenshots. It is under `eleven-refinement/reliability/` alongside the coordinator’s frozen evidence. Per-commit validation records identify the runtime and suite. The existing account, retry, paused-start, exact-tie, stale-version, illegal-play and atomic-publication tests remain in the ranked suites. All ranked tests and measurements used local fixtures.

The ranked browser regression drops an actual accepted HTTP reply from the local API and checks that a status read recovers it with exactly one submission. Both online and offline runs passed with Playwright 1.64.1 and its matching Chrome for Testing 156. The initial run using system Chromium 155 with Playwright 1.66.1 timed out during the synthetic sign-in redirect. With matching versions the redirect completed. Offline emulation also required setting the reloaded document’s connection indicator while transport was disconnected. The test checks both signals. The standalone Chromium 155 offline flow restored a full 50-team result and its independent Best run. Static release/subpath and deployment checks remain with integration.
