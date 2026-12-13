`legacy-daily.json.gz` contains real saves and reports generated with the engine at `d771e6f` before daily challenges were removed. Gzip keeps the full eleven-round, 50-team completed save and duplicated portable-export bytes small; no board reports are omitted.

The decompressed JSON has SHA256 `8179db86ef11f3e729a174758bc5f34ba2f8f63826ea931d83b2b005e0c663fe` and contains:

- `draft`: Normal, 11 December 2026, two picks in slots 0 and 2, one reroll used, an outstanding full offer with assigned traits/profiles.
- `active`: the same daily draft completed with Quick Draft, then two rounds played with the shared reserve planner. Its original seed, field, readiness and reports are retained.
- `completed`: that tournament after all eleven rounds, with report ID `1037273537-1d533eb2472f6124`.
- `history` and `career`: serialized Best runs and Career containing that result plus a 10 December Grandmaster result. The latter report omits difficulty, as older records did; its Career record has the existing Grandmaster attribution.
- `backup`: an unmodified version-one portable export of `active` and both independent completed reports.
- `nextRoundHash`: SHA256 of the third round after applying the existing reserve planner, with noninteger values normalized to twelve significant digits for supported V8 versions.

`tests/legacy-daily.test.mjs` uses these old outputs as independent migration oracles. Browser CI also loads the completed save and both ledgers. To inspect the stored JSON:

```bash
gzip -dc tests/fixtures/legacy-daily.json.gz | python3 -m json.tool
```
