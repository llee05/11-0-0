# Data audit, 25 December 2026

Release-pass Worker 4 audit of the historical catalogue, player records and saved data, starting from the coordinator commit `0a6038d` (catalogue release `6ca89d23…`). The corrections below form one catalogue release, `92effab5…`. Rules, opponent policy and the ranked protocol are unchanged in this release.

Every factual change below cites the source it was checked against. Where a record could not be verified, it is listed under "Flagged, not changed" and left as published. Missing data stays missing.

## Scope and method

| Area | Method | Result |
| --- | --- | --- |
| FIDE ratings, 1972–2026 | Re-extracted all 28 official and archived lists from the pinned ZIPs with `scripts/ratings/extract-fide.py` and compared with `data/fide-snapshots.json`. | Byte-identical output; all archive SHA256 values match `data/rating-sources.json`. |
| Chessmetrics estimates | Re-fetched or reused the 43 Legends tables and 23 historical tables, checked SHA256 and reparsed. | All 66 tables match their pinned hashes and parse to the stored observations. |
| Era adjustments | Recomputed `rankEquivalent` for all 15,545 editions from each list's stored top-100 distribution against January 2026. | Every `rating = rawRating + eraAdjustment`; maximum `|eraAdjustment|` is 150, reached by 34 editions. |
| Snapshots | Checked every country snapshot for a complete source-ranked top five and the 2700 source-rating cutoff. | 281 draftable snapshots and 3,101 opponent-only snapshots; all complete and on the correct side of the cutoff. |
| Federations | Compared every period-federation label with `data/federations.json` and `federations.source.json`. | One unlabelled federation, AHO (corrected below). |
| Identities | Grouped all 4,138 catalogue people by accent-insensitive display name, then checked each group against Chessmetrics player profiles, OlimpBase player histories and FIDE profiles. | 27 same-name groups: 17 corrected, 10 reviewed and kept separate. |
| Biographies | Checked all 116 records for catalogue presence, sourced fields and dates; checked peaks and birth dates against the 1967–2001 OlimpBase archive. | One peak corrected; four birth-date conflicts flagged. |
| Career traits | Checked all 116 profiles for a catalogue person, a known trait and an https source. | All present. The cited pages were not re-read for each trait rationale; that review remains outside this audit. |
| Notable games | Checked all 12 games for catalogue participants and sources. | All valid. |

`tests/data-integrity.test.mjs` now enforces these checks. It passed on `0a6038d` before any data change, and passes on the corrected data.

## Corrections

### Cross-era identities

Fifteen players had Chessmetrics estimates and later historical FIDE records under two person IDs. The game treated each pair as two people, so the same player could appear twice in one all-time field or on two teams. Each pair below matches on name, federation and birth date: the birth month comes from the Chessmetrics player profile and the full date from the OlimpBase player history, which runs continuously from the June 1967 list. The Chessmetrics ID stays canonical, so drafted editions, career traits, biographies and notable games keep their IDs.

| Player | Canonical ID | Linked FIDE records | Born |
| --- | --- | --- | --- |
| Miguel Najdorf | `chessmetrics:91045` | 1972–1984 | 15 April 1910 |
| Julio Bolbochán | `chessmetrics:14095` | 1972–1992 (IDs 310, 100056) | 20 March 1920 |
| Oscar Panno | `chessmetrics:97461` | 1972–1994 (IDs 302, 100153) | March 1935 (Chessmetrics); OlimpBase lists 17 March 1935 and 12 March 1932 in different lists |
| Raúl Sanguinetti | `chessmetrics:114671` | 1972–1992 (IDs 329, 100030) | 3 February 1933 |
| István Bilek | `chessmetrics:12258` | 1972 | 11 August 1932 |
| Gyözö Forintos | `chessmetrics:39024` | 1972 | 30 July 1935 |
| Mikhail Botvinnik | `chessmetrics:15154` | 1972 | 17 August 1911 |
| William Lombardy | `chessmetrics:77019` | 1976–1978 | 4 December 1937 |
| Svetozar Gligoric | `chessmetrics:44611` | 1972–1982 | 2 February 1923 |
| Aleksandar Matanovic | `chessmetrics:82815` | 1976 | 23 May 1930 |
| Borislav Ivkov | `chessmetrics:58111` | 1972–1986 | 12 November 1933 |
| Bruno Parma | `chessmetrics:97934` | 1978–1980 | 30 December 1941 |
| Milan Matulovic | `chessmetrics:83180` | 1972–1974 | 10 June 1935 |
| Vlastimil Hort | `chessmetrics:55671` | 1972–1992 (IDs 18546, 4600029) | 12 January 1944 |
| Miroslav Filip | `chessmetrics:37858` | 1972–1988 | 27 October 1928 |

Sources: each entry in `data/identity-links.json` cites its Chessmetrics profile (`http://www.chessmetrics.com/cm/CM2/PlayerProfile.asp?Params=…`) and OlimpBase player page (`https://www.olimpbase.org/Elo/player/…`).

The Botvinnik gap was recorded, but left open, in [early national coverage](early-national-coverage-2026-10-29.md).

### FIDE ID transfers

Each of these players has one continuous OlimpBase history across a change of FIDE ID. Each link points to the later ID and cites the OlimpBase page and the FIDE profile.

| Player | IDs | Born | Evidence |
| --- | --- | --- | --- |
| Suat Atalik | 58475 → 6300014 (Turkey) → 14401487 (Bosnia and Herzegovina, from July 2000) | 10 October 1964 | ID 6300014 now belongs to Muhammed Batuhan Dastan, born 1997. Before the fix, Turkey's 1994–2000 board one displayed as Dastan. |
| Sergei Movsesian | 13300709 (Armenia, 1996) → 310204 (Czech Republic, from January 1997) | 3 November 1978 | |
| Ernesto Inarkiev | 13800213 (Kyrgyzstan) → 4162722 (Russia, from January 2001) | 9 December 1985 | |
| Dorian Rogozenko | 13900137 (Moldova) → 1210319 (Romania) | 18 August 1973 | |

### Reused FIDE IDs

FIDE has reissued these IDs. The catalogue showed each earlier record under the current holder's name, even though the holder was born after the list date. Name-qualified links now keep each earlier record under its printed name. Each link cites the current holder's FIDE profile.

| ID | Earlier record | Current holder |
| --- | --- | --- |
| 13800027 | Boris Kantsler, Kyrgyzstan 1994–1998 | Melis Mamatov, born 1996 |
| 4300033 (and 46639) | Philip A. Clemance, New Zealand 1988–1994 | Bobby Cheng, born 1997 |
| 10000100 | Neils Lauritsen, Uganda 1994 | Arthur Ssegwanyi, born 1988 |
| 14300133 | Arthur Kobese, South Africa 1996 | Calvin John Klaasen, born 1987 |
| 6500013 (and 7862) | J. Gutierrez, Costa Rica 1980–1994 | Alfonso Jose Alfaro Rojas, born 1989 |
| 9800034 | Richard Battin, Seychelles 2000 | Dericka Figaro, born 1994 |

Yemen 2002 printed ID 9400273 as "Hatem, Ibrahim Ahamed" beside "Al Hadarani, Hatim" (9400125). Later lists print 9400273 as Hatim Al-Hadarani, born 1959, so the 2002 five showed the same name twice. The 2002 record now keeps its printed name. Whether it is the same person as either Al-Hadarani record is unverified. Sources: the January 2002 list (`https://ratings.fide.com/download/jan02frl.zip`) and FIDE profile 9400273.

### Federation label

The FIDE federation list leaves AHO without a name, so twelve snapshots (1998–2026) displayed the bare code. They now read "Netherlands Antilles", following OlimpBase (`https://www.olimpbase.org/2010/2010aho.html`). The flag stays the neutral ⚑, as for other historical federations.

### Biography peak

András Adorján's record gave a peak of 2570 in January 1984, citing a Wikipedia infobox ("Peak rating 2570 (January 1984), Peak ranking No. 20 (July 1984)"). The official July 1984 list rates him 2580, shared 20th. The record now gives 2580, 1 July 1984, citing `https://www.olimpbase.org/Elo/player/A/Adorjan%2C%20Andras.html`.

## Effects of the correction

- 98 opponent-only editions now resolve to the correct person. No draftable edition changed its ID, rating, rank or snapshot.
- Grandmaster all-time field. Before the fix, Najdorf appeared on ARG A and ARG B, Gligoric on YUG A and YUG B, Panno twice in ARG A, and Hort twice in CSR A. Each now appears once. The replacements, from the same federations and selected by the unchanged A/B rule, are:

  | Team | Removed | Added |
  | --- | --- | --- |
  | ARG A | second Panno | Sanguinetti 1964 |
  | ARG B | Sanguinetti, Najdorf 1972 | Guimard 1952, Campora 1986 |
  | YUG B | Gligoric 1974 | Trifunovic 1954 |
  | CSR A | second Hort | Pachmann 1968 |

  Four-board team ratings change by at most 3 points; the strongest 16 teams are unchanged.
- Career traits now apply to eight more opponent-only editions: Botvinnik in 1972 and Najdorf in 1972–1984. This expands career-trait assignment. Under the project rules it needs `TRAIT_RULESET` `career-traits-7`. That constant belongs to Worker 1's `dist/traits.js`, so this release rides Worker 1's bump; the integrator should confirm that the combined release carries it.
- The catalogue release changed, so every replay identity and every version-4 save from `0a6038d` is now incompatible. The ruleset guard records the new identity and retires the old one. Saves are backed up, and completed saves are recorded (see below).

## Flagged, not changed

| Item | Evidence | Why it stays |
| --- | --- | --- |
| Ten same-name groups (Mopati, Khetho, Al-Ghasra, Gator, Nelis, Al-Takrori, Saeheng, Mamadshoev, Khouseinov, Al-Hadarani) | `data/identity-audit.json` gives each group's reason and sources. | No birth date or continuous history links the records, and several IDs now belong to other players. In 1998 Saeheng and Mamadshoev each appear twice in one source top five; merging them would change a source-ranked top five. |
| Perry → Hesketh (9100040), Thamtavatvorn → Pitirotjirathon (6200206), Allam → Damaj (11501731), Yaaqoub → Ishak (12200336) | Name changes under one ID with no birth-date evidence | Could be a renamed player or a reissued ID; neither is provable from the available sources. |
| Spassky's peak date, January 1971 | OlimpBase marks lists before July 1971 as unofficial. | The record cites its own source; the official-list question is noted for a later biography pass. |
| Birth dates: Avrukh (bio 10 February 1978, archive 8 January 1978), Jakovenko (29 June 1983; archive 19 and 28 June), Vachier-Lagrave (21 October 1990; archive 20 October), Janowski (25 May 1868; Chessmetrics June 1868, possibly Old Style/New Style) | Sources disagree. | `data/README.md` omits disputed birth dates only after review; these need a primary source before any change. |
| Reshevsky and Smirin have no birth date | The archive has one. | Missing data stays missing until a cited record is added deliberately. |
| TPE, ENG, SCO and WLS use the ⚑ flag | Presentation only | Not a factual claim. |

Petrosian, Reshevsky and Larsen show higher archive values on unofficial pre-July-1971 lists; their records follow official lists and are correct. Korchnoi's peak is verified under the source spelling "Kortschnoj".

## Era representation

Draftable country snapshots by decade: 1930s 2, 1940s 4, 1950s 13, 1960s 16, 1970s 7, 1980s 5, 1990s 18, 2000s 48, 2010s 100, 2020s 60. Legends editions span 1850–1920 in eight collections.

Grandmaster all-time team editions by decade: 1930s 3, 1940s 2, 1950s 13, 1960s 8, 1970s 30, 1980s 31, 1990s 34, 2000s 46, 2010s 40, 2020s 38.

Coverage follows the published sources. Modern decades dominate the draft pool because only 2700+ source-rated country-years qualify, and FIDE lists after 2000 contain many more such players. This audit makes no rebalancing change.

## Saves

`tests/fixtures/release-pass-saves.json.gz` holds version-4 saves captured at `0a6038d`: a draft, a mid-tournament game, completed Swiss and round-robin games, a ranked mid-run, Best runs, Career and a portable backup. On the corrected release, `tests/save-compatibility.test.mjs` checks the following:

- The fixture saves no longer restore and are not mutated.
- Each incompatible save keeps its own numbered backup (`11-0-0:save:v4:backup`, then `:2` up to `:20`) instead of overwriting the previous one.
- Completed saves become one Best-run report and one Career record, labelled with their original identity.
- Independent Best runs and Career records stay readable, and the portable backup imports its reports.

A browser check against the running game confirmed the same behaviour. On `0a6038d` the earlier backup was overwritten and nothing was recorded; on the corrected release the earlier backup survives, the save moves to `:backup:2`, and Best runs and Career each gain the completed report.

QA seeds: the guard Quick Sim seed for each difficulty and format, plus difficulty-audit draft indices 0–63 for every field. Each game validates, restores byte-for-byte after reload, round-trips through a portable backup and becomes a report once incompatible. The default test run checks index 0; `FULL_TEST=1` checks all 64 and replays each twice.

Saves from the coordinator release no longer restore under the corrected catalogue. The captain accepted this on 25 December, on the condition that it ships in the same release as the `career-traits-7` rules change. That rules change retires every current save on its own, so this correction retires none that it would not. No migration is added. A trial migration of the captured saves restored only 4 of 10, and a rules change cannot be migrated at all.

Five pinned-identity tests in `tests/legacy-daily.test.mjs` now skip once the captured identity is retired. A new test checks that those saves are rejected unchanged and still become reports. `tests/difficulties.test.mjs` expects previous-policy saves to be rejected once the identity changes. `tests/captaincy.test.mjs` uses tournament seed 26 for its lower-expectation recovery case, because seeds 1–25 no longer produce that situation under the corrected opponents. It still exercises the same planner rule.

## Difficulty

The catalogue correction changes only the opponents described above. The full difficulty audit, compared with the release-pass baseline:

```bash
node scripts/audit-difficulties.mjs --pool 10000 --runs 1000 --overall 200 --workers 8 --output /tmp/difficulty.json
node scripts/compare-balance.mjs --baseline reports/release-pass-baseline-2026-12-24.json --difficulty /tmp/difficulty.json --output /tmp/comparison.json
```

A full run of this audit on the corrected catalogue was started on 25 December and stopped at 950 of 7,200 tournaments, when the shared machine ran low on memory. No partial result is reported. The integration job runs the full audits after merging, as the plan assigns.

Expected range. The correction keeps every draftable edition and every rule unchanged. Only four Grandmaster all-time teams change, by at most 3 rating points each. Normal and Master fields change only where an opponent-only snapshot now shows the correct person. Every row should therefore stay inside the plan's acceptance ranges, compared with [the baseline](release-pass-baseline-2026-12-24.json):

| Check | PASS |
| --- | --- |
| Exceptional perfect-run rate, each of six fields | Normal 5–10%, Master 1–3%, Grandmaster 0–0.5% (baseline 5.5/2.0/0.3% Swiss, 7.2/1.6/0.1% round robin) |
| Ordinary Quick Draft mean wins, each field (n = 200) | Within ±0.35 of baseline |

The largest effect, if any, would be on Grandmaster fields, which meet the corrected Argentina, Yugoslavia and Czechoslovakia teams.
