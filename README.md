# 11–0–0 · The Fantasy Chess Olympiad

Draft a team from historical country-year rating lists, choose five players, and chase eleven tournament wins.

## Run locally

Requires **Node.js 22.13 or newer** (for built-in SQLite). The local app needs no npm dependencies. Run from this repository's root:

```bash
npm start
```

Open http://localhost:4173. `npm run dev` starts the same server; set `PORT` for another port. The server creates `.data/catalogue.sqlite`, applies pending schema migrations and imports the checked-in rating catalogue. Override `DATABASE_PATH` to choose another database file. Game progress still saves in the browser; SQLite stores the shared historical player catalogue.

Edit the maintained HTML, CSS and ES modules in `dist/` directly. Local development and Sites load `/api/catalog`. For static hosting, `npm run build:cloudflare` exports the same SQL catalogue to `release/cloudflare/catalog.json` and builds a separate browser release in `release/cloudflare/`; `npm run build:pages` produces `release/pages/` for GitHub Pages. Serve the generated output over HTTP; serving `dist/` alone still requires the API. Sites builds add generated `dist/server/`, `dist/client/` and `dist/.openai/` directories without replacing the maintained source files.

## Play

- **Appearance:** Use the moon/sun button in the header to toggle dark mode. The scorebook follows your system theme until you choose one; your choice is saved separately under `11-0-0:theme` and shared across tabs. Theme controls also work while the catalogue loads or is unavailable.
- **Country-year rolls:** USA 2026 and USA 2022 are separate rollable options. Every offer shows its source list's five highest standard-rated players, ordered by the original rating. Playable snapshots follow the [country-year eligibility rule](#comparing-eras). Rolls favour strong, deep rosters: weight doubles per 50 Elo of the mean of the available leader and the available top-three average. Every qualifying snapshot with an eligible player remains possible. Olympiad participation is never a selection filter.
- **Legends:** Eight rollable collections add forty distinct pre-1927 players. Each shows five strong sampled editions across countries and dates, with individual source links. These are fictional draft collections, not national teams; they do not enter the national opponent field. The same person cannot be picked again from a later country-year edition.
- **Draft:** Pick five distinct people. **Compare candidates** shows the complete offer side by side with trait conditions, workload, daily swing and starting form; Classic also shows the shared Quick Draft reference outlook. Expert hides rating-derived estimates. You can draft directly from the comparison. Two nation rerolls are available. Already-drafted players remain visible and disabled; lower-ranked players never replace them. Only snapshots with an eligible pick can be rolled. **Complete my team** (Quick Draft) can complete a squad using projected eleven-round strength from ratings, traits, styles, stamina, starting form and consistency.
- **Quick Sim:** From the draft, choose **Quick sim** to keep your existing picks, fill empty slots and simulate all eleven rounds with automatic reserve rotation. It uses the same full tournament rules, traits, fatigue and form as manual play. Results include every round, all boards and full standings, and save normally. It uses the same profile-aware picks as Quick Draft, retaining existing picks and offers. With a complete squad, it immediately simulates that team.
- **Player traits:** Famous players have fixed, sourced career-inspired traits across their year editions; see [career-inspired traits](#career-inspired-traits) for coverage and sources. Everyone else rolls one of 25 abilities or no trait (25% chance) with each new draft offer. A picked trait stays for the game and survives reloads. The **Player traits** guide explains every effect and links the career trait sources. Trait rolls are visible in both modes.
- **Player records:** Click a player's name or portrait for their source-edition details. All players have a record; the 116 players with existing career sources also have a short biography, two achievements and documented style notes. The first batch includes 103 freely licensed photographs with visible credits; other portraits use initials. Age follows the source-list date when a verified birth date is available. A published FIDE peak appears only once its dated observation has been reached; otherwise the highest sampled source rating is explicitly labelled as a selected observation, not a career peak. Career summaries cover the wider career; the Olympiad section shows only verified appearances before the source year, with medals and citations. The wider record uses a sidebar on desktop and scrollable tabs on phones for the career overview, style, earlier Olympiads, achievements and sources. References expand in place; edition notes collapse on phones. Close with Escape, the close button or a click outside. Records also open over match preparation and Best runs without changing the game. **Players & editions** retains a separate **Editions** control for the rating history. Editable records and source conventions are described in [the data guide](data/README.md#player-biographies).
- **Player profiles:** Each player has a playing style plus stamina and consistency rated 1–5. Famous players use fixed game presets derived from their career trait archetype; other players roll profiles with each offer. Everyone rolls starting form. These numerical values are fictional balance choices. Both your squad and all 49 opponents use the complete system.
- **You are the captain:** Draft the five players, choose four starters, rotate the reserve and manage fatigue. **Team profiles** shows each player's style, stamina, form and consistency. There are no captain attributes, staff slots or leadership bonuses; [the captaincy notes](data/captaincy.md) record this design decision.
- **Lineup:** Four active boards and one reserve. Choose an empty slot before picking; click two filled slots to swap. Active boards start in era-balanced game-rating order. Between rounds, use **Arrange boards** above the match report or in the preview. Compare each board’s opponent, colour, conditions and readiness, then move a starter up/down or choose a player to swap. Changes save immediately. **Order by rating** restores the active four to game-rating order; the reserve stays out. A reserve substitution takes the exact board being rested, preserving the other positions.
- **Modes:** Classic shows era-balanced game ratings with the source rating and adjustment. Expert hides both ratings on draft cards; use traits, styles and your chess knowledge. The archive and source dialogs remain available as reference material.
- **Olympiad:** Face the 49 strongest all-time national A/B lineups derived from era-balanced country editions in the catalogue, alongside your fantasy squad in a 50-team field. Each opposing roster can mix eras; Russia and the Soviet Union remain separate. Open **All-time field** to inspect the teams and their source editions. Play eleven rounds with no rematches. A match win gives 2 match points; a draw gives 1. All 50 teams play every round.
- **Match sheet:** Compare the teams and projected board points, then inspect each matchup with explicit piece colours, source, era-balanced game and effective ratings, visible modifier calculations and win/draw/loss bars. Both reserves appear below the boards. Conditional specialist and counter bonuses reach up to 80 effective Elo, allowing a lower-rated player to outperform a stronger player in favourable conditions; generalists receive a smaller constant bonus. Published source ratings stay unchanged, and manual board choices are retained.
- **Match preparation:** Match preparation combines board order, reserve selection, shared planner advice and full forecasts in one responsive dialog. **Arrange boards** focuses the first board selector; board swaps keep the affected selector focused and in view. Closing the dialog returns focus to the control that opened it. The projected board-point change compares the current lineup with the lineup when the dialog opened; it never rerolls the fixture or mutates fatigue. Recommendations show neutral-performance current-round match expectations alongside their recovery horizon.
- **Stable rounds and colours:** Seeding and the last rating tiebreak use the roster's strongest four era-balanced game ratings, fixed at registration. Substitutions and manual board swaps cannot change pairings, standings order, board colours or abstract conditions. Colour allocation considers team and individual histories and projected reserve-related board shifts, balancing white/black appearances and discouraging long colour runs while retaining alternating boards and two whites per team. Rotations can still make perfect individual balance impossible.
- **Stamina and fatigue:** Every player, including all opponents, carries fatigue load from 0–100. A played round adds `14 − stamina` load (9–13); sitting out removes 30. Each point above 24 costs 0.5 effective Elo, up to 38; grinders lose half as much. Recovery occurs after a played round, so swapping or previewing cannot erase fatigue. Squad, opponent-roster and rotation views show the load and penalty.
- **Reserve planning:** Opponents compare all five possible reserves over up to three remaining rounds, maximising expected match points from era-balanced game ratings, traits, playing styles, draw chances, fatigue, form and recovery. Current fixtures use their known conditions and projected opposing lineup; unknown future rounds use a neutral 2720 reference mix. They cannot see future results or daily performance. Choose your own reserve manually or use **Use recommended lineup**. **Auto-rotate & finish** uses the same planner for your team before every remaining round. AI boards remain ordered by game rating. Your recommendations preserve your chosen board positions, replacing a rested starter in that exact slot; automatic finishing uses that same rule.
- **Form and consistency:** Form runs from Cold to Hot (−2 to +2), worth 6 Elo per level. Beating or falling short of the expected board score by more than 0.15 changes form one step; resting moves it toward neutral. Consistency 1–5 narrows the daily performance swing from ±16 to ±2 Elo (±16, ±12, ±8, ±4 and ±2 for consistency 1–5). Each player's daily performance is fixed for the round; previews and board moves cannot reroll it.
- **Results:** A tournament story shows individual scores, the top scorer, your biggest underdog board win, closest match and your place after every round. Select a round to review its report. Forecast totals describe the boards actually encountered, not an unconditional tournament expectation. The same story is available in archived Best runs. Review individual boards, previous rounds and full standings, or copy your result. Match reports show source/effective ratings, traits and readiness; open **Performance breakdown** for each player's full modifier and post-game details. Pre-match forecasts show the full calculations directly. Starting over asks before replacing progress.
- **Best runs:** Open **Best runs** from the main navigation to revisit your three best completed games. Records rank by match points, wins, finishing place, Sonneborn–Berger and board points; exact ties keep the earlier record. Each includes the five-player squad and source editions, individual scores, all eleven complete match reports with performance breakdowns, every round's 25 team scores and the final 50-team standings. Manual play, Auto-rotate & finish and Quick sim all record results automatically. Records stay in this browser across new drafts and reloads; reviewing one leaves the active game untouched. An existing completed save is recorded on its next load; previously discarded games cannot be recovered.
- **Offline play:** Open **Saves & offline** and choose **Make available offline**. Preparation verifies a complete release of the app, fonts, artwork and catalogue before enabling it; you can then reload, draft and play all eleven rounds without a connection. Updates wait for your chosen reload or for old tabs to close. Local SQL hosting, Sites builds and both static releases use the same workflow; local development captures the offline manifest at server startup, so restart after source edits before preparing an offline copy.
- **Portable backups:** Open **Saves & offline** in the footer to download the active game and Best runs, export reports alone, or select a JSON backup. Import validates and previews the file, then asks before replacing the game; independent reports can be merged without changing it. Compatible games resume on another browser with the same rules/catalogue. Previous browser data is backed up before replacement. Tabs use shared write locks where supported and pause on stale-save conflicts; load the latest game or export the paused tab. Viewing reports and changing views never rewrite an unchanged save. Storage failures retain a visible download option.
- **Resume:** Valid version-4 saves resume from browser local storage. Version-1, version-2 and version-3 games remain under their original keys; the new profile rules start with a fresh draft. Incompatible or malformed version-4 saves are copied to a backup key before replacement.

## Rating data and historical coverage

The playable catalogue contains **273 country-year snapshots**, **8 mixed-country Legends collections**, **1,405 player editions**, including 40 pre-1927 Legends, across **33 national federation codes**. Official-list coverage is **1972–2026 every two years**, plus **38 qualifying historical country snapshots from 1932–1970**, selected from 54 audited source snapshots beginning in 1927. The schedule is 2026, 2024, …, 1928, plus 1927, the first Olympiad year. **44 of the 51 scheduled years are playable.** The audited 1927, 1928, 1930, 1936, 1938 and 1976 country snapshots fall below the source-rating cutoff; January 1944 remains an explicit affiliation-audit gap. Seven neutral `FID` observations are retained in the source data and excluded from country rolls.

Sources:

- [Official FIDE rating downloads](https://ratings.fide.com/download_lists.phtml): January standard lists for 2002–2026.
- [OlimpBase's transcribed historical FIDE lists](https://www.olimpbase.org/Elo/summary.html): 1972–2000. The available 1972 list is July and 1974 is May; other imported periods use January. Source notes record incomplete early coverage of women and missing activity flags.
- [Official FIDE federation rankings](https://ratings.fide.com/top_federations.phtml): federation names and country codes, supplemented by historical names such as the Soviet Union, East Germany and Yugoslavia. A player's federation is taken from that period's list.
- [Chessmetrics](http://www.chessmetrics.com/cm/): 2,300 historical estimates across January 1927 and every even year from 1928–1970 are retained in `data/historical-observations.json`, with original URLs and hashes. Separate affiliation audits establish 54 source top fives: Soviet Union 1927/1928 and every even year from 1946–1970; USA 1930/1932/1934/1936/1940/1942/1956 and every even year from 1960–1970; Hungary 1938/1956/1958/1960 and every even year from 1964–1970; Yugoslavia every even year from 1952–1970; Argentina 1952/1954/1956/1958/1960/1964/1966; and Czechoslovakia 1968. These are **estimates, not official FIDE ratings**, which began in 1971.

**Early country coverage is selective.** The January 1944 source table is retained, but no complete national top five has passed the affiliation audit. The archive shows that year as a gap. Other early country-years also remain unavailable until their top fives can be verified; [the 2026-10-29 coverage report](reports/early-national-coverage-2026-10-29.md) lists the blocked candidates and the reasons. Each included country's fifth member appears within the source top 100 and every higher-ranked possible member is checked. `data/historical-affiliations.json` preserves 1,132 player/year decisions, source URLs, temporal qualifications and identity links. The 1952–1970 additions cite OlimpBase Olympiad, team-championship and national-championship records, plus the 1967–1971 FIDE lists, on each side of the January list date. National careers support explicitly labelled continuity inferences; these are not claims of exact-month FIDE registration. Ambiguous wartime and emigration cases are not forced into unsupported national assignments. The January 1930 source's duplicate Takács entries remain documented; neither alters the American top five.

All titles and sexes are eligible. An explicit inactive flag excludes a player; inactivity is not inferred when historical lists lack reliable flags. Countries need at least five listed eligible players. Ties use source name, then source ID. Birth country, current citizenship and Olympiad team rosters are not substituted for the period federation. Historical name spellings and IDs may vary; unique matching source names and sourced identity crosswalks link older records to later FIDE identities where possible. Namesakes remain separate.

**Players & editions** searches canonical people by name, federation or year, including accent-insensitive aliases. Filter by period federation and source era, then open a player to compare every sampled source/game edition and its citations. Namesakes remain separate; these observations do not claim exhaustive career peaks. Each snapshot records its source date, URL, archive SHA256 and published player ratings. The in-game **Countries & years** archive exposes available years, top fives, source notes and coverage gaps.

### Comparing eras

**The main game uses era-balanced ratings in both Classic and Expert.** Each source-list rating maps to the same world rank in the fixed January 2026 reference list, with tied source ratings sharing their reference-rank mean. The mapping interpolates between source anchors, preserves rating gaps beyond the observed endpoints, rounds to whole points and caps changes at ±150. Short Legends lists use only their published ranks; no missing top-100 tail is invented.

**These are fictional balance values, not estimates of how historical players would perform today.** Published FIDE ratings and Chessmetrics estimates remain unchanged in `rawRating`; `eraAdjustment` records the difference and `rating` is the game base. Draft cards, sources, forecasts and reports distinguish them. Morphy’s June 1859 source estimate of 2743 becomes a 2840 game rating (+97). Match modifiers then produce effective Elo.

The same game bases feed draft weights and automatic picks, initial/AI board order, national opponent selection, immutable tournament seeding, forecasts, reserve planning, simulation and save validation. Country top-five membership/order and eligibility continue to use source ratings. A visible disclaimer and **How ratings work** dialog explain the rule. See [release details](reports/era-balanced-release-2026-10-21.md).

Only country-year snapshots containing a player with a source rating **2700 or higher** are playable. A top rating of exactly 2700 qualifies; 2699 does not. Era adjustments do not affect this cutoff. Qualifying snapshots retain their complete top five, including players below the cutoff. The checked-in source observations retain excluded snapshots for reproducibility. The shared seed builder applies `MINIMUM_TOP_RATING` before SQL imports, static exports and national field selection.

The 2700 cutoff removes 193 previously playable country-years and 19 federation codes: Austria, Belgium, Bosnia and Herzegovina, Brazil, Canada, Croatia, Czechoslovakia, Denmark, Egypt, Estonia, Moldova, Mexico, Peru, Romania (`ROM`; qualifying `ROU` lists remain), Serbia, Switzerland, Sweden, Turkiye and United Arab Emirates. Federations with qualifying years retain those years and lose their weaker lists. Legends are mixed-country collections and keep their existing selection policy. The catalogue release changes, so existing active games and drafts are backed up and rejected through the usual archive-change notice before a fresh draft; independent Best-run reports remain readable.

No actual chess moves are played: each board samples an outcome from Elo expected score, a draw probability, color advantage, fatigue, traits, styles, form and daily performance. Tournament randomness is seeded; the same squad, traits, profiles, seed and reserve decisions produce repeatable results.

Effective rating gaps use `E = 1 / (1 + 10 ** (-gap / 320))`, including a 28-point White advantage. The scale of 320 makes favourites more dependable than the previous 400; it is a game balance choice. Draw probability still falls with the gap and responds to traits/styles, while `win + draw / 2` retains that expected score. Source observations and conditional trait effects are preserved; the national opponent field now ranks era-balanced country editions.

### Career-inspired traits

The curated career traits cover every person with a sampled catalogue edition rated at least 2750, plus many other recognizable players. They include Nepomniachtchi, Firouzja, Mamedyarov, Rapport, Svidler, Leko, Adams, Keres, Bronstein and Seirawan alongside the original champions. Each career trait highlights a sourced recurring aspect of play; younger players' profiles describe their careers so far, and some sources explicitly describe changes in style. Profiles match canonical person IDs, including sourced cross-era links; the modern Tigran L. Petrosian remains a separate person. Sources and rationales are in `dist/traits.js`, the in-game guide and [the trait data notes](data/traits.md).

All numerical modifiers, drawbacks and conditions are **fictional balance rules**, not measured strengths or biographical weaknesses. Unprofiled players' random traits make no claims about their real styles. Match conditions (opening theory, sharp play, quiet maneuvering, technical endings and time pressure) are abstract, seeded inputs, not positions from simulated moves. Effects are resolved simultaneously for both sides; counters reduce positive bonuses, and Elo bonuses are bounded at 80 per side. Draw modifiers change variance while retaining the expected score implied by effective Elo and color. Match previews and reports distinguish source Elo, fatigue and trait bonuses.

Roll each draft candidate's trait once when creating an offer. Save the offer and the selected player's assignment; rendering, opening dialogs and reloading never reroll them. A new offer can generate a different unprofiled trait. Opponents receive their own deterministic assignments at tournament start and retain them throughout. Traits live in browser game state and a versioned pure rules module; they do not change the shared SQL source catalogue.

The curated traits use `career-traits-6`; profile rules remain `squad-profiles-4`; era-balanced game bases use `era-balanced-1` and simulation rules `olympiad-8`. Weighted drafting uses `competitive-draft-1`. Saves include all these rules and the catalogue release. The 50-team field uses `olympiad-8`; existing 32-team Best-run reports remain readable with their original field size. Earlier active or completed version-4 saves are preserved under `11-0-0:save:v4:backup` before a fresh draft starts; they cannot be resumed under the changed rating arithmetic. Existing Best-run reports remain independently readable, with their rating model labelled. Version-1 through version-3 saves keep their original keys.

Playing style is separate from an individual ability: attacking favors sharp play, positional favors quiet/technical conditions, defensive counters attacking styles, and universal provides a small constant bonus. Fixed famous-player presets are interpretations of the career trait's game archetype; stamina and consistency are not sourced measurements of those real people. Other profiles are random game data. Current form evolves separately from immutable starting profiles, on both sides. Previews and reports show each modifier and the form after a game; the all-time roster dialog exposes opponents' current profiles and fatigue.

### Reproduce or extend the catalogue

The checked-in source data makes normal startup independent of external websites. To reproduce the official-list extraction, install Python 3 and run:

```bash
npm run data:import
npm run db:seed
```

The importer downloads only missing archives to `.data/rating-archives/` and validates them against `data/rating-sources.json`. Set `RATINGS_CACHE` to reuse an archive directory. Updating a source requires deliberately updating its pinned checksum and reviewing the resulting top fives. Run `npm run data:historical` to regenerate the audited early snapshot from `historical-observations.json` and `historical-affiliations.json`. The importer rejects a country if any player ranked above its fifth member lacks a sourced affiliation or explicit exclusion. Other early country rosters remain unavailable until their affiliations and country rankings are verified. The 1927 Soviet country label does not imply FIDE membership; the Soviet Union joined FIDE in 1947.

### All-time tournament field

The tournament keeps 50 teams: your squad plus the strongest 49 national A/B teams. The 2700-filtered catalogue supplies 50 complete A/B candidates for those 49 places (previously 80). Build the field from the playable catalogue as follows:

1. Keep each person's highest era-balanced country edition. A player who represented multiple federations belongs to the federation in that edition. Equal ratings prefer the latest year, then federation code and edition ID.
2. Within each federation, rank those distinct people by era-balanced game rating. Its first five form the A team; its next five form the B team. Each roster has four starting boards and a fifth reserve. Opponents can rotate that reserve to rest tired starters during the simulation; roster allocation stays fixed. No person repeats across opposing teams.
3. Rank all complete A/B teams by the sum of their four starting ratings, before display rounding, and select 49. B teams receive no reserved places. Russia (`RUS`) and the Soviet Union (`URS`) are independent federation pools. No C teams are generated.

These are **best observed editions**, not complete career peaks: two-year sampling, source top-five cutoffs and selective early coverage can omit stronger editions or players. Historical source estimates remain labelled and immutable; gameplay uses the separately displayed era-balanced values. Legends collections are excluded from national allocation because they infer no federation. The **All-time field** dialog lists every opponent and links each player's edition to its original country-year source. Your fantasy squad is independent of opposing roster allocation and may draft the same historical person as an opponent.

`data/identity-links.json` documents verified ID changes and name-qualified exceptions. It prevents duplicate transferred players without merging namesakes, including the two Andrei Sokolovs, or reused historical IDs (Oll/Ladva and Braga/Codenotti). The original source IDs remain in the observation files. Identity-link changes advance the catalogue release automatically; bump the policy marker in `CATALOGUE_FORMAT` after changing selection rules. Existing incompatible browser saves are backed up before a new draft starts.

`server/catalog-seed.mjs` assembles catalogue rows from the source files; `server/catalog.mjs` supplies atomic SQL replacement and catalogue queries. SQLite and D1 use the same six-table schema: sources, periods, country snapshots, people, player editions and metadata. Imports are separate from schema-only migrations. A changed release replaces stale rosters atomically; browser saves carry the release ID to reject incompatible data safely.

## Architecture

The interface is a player's scorebook: warm paper, blue-black ink, a cloth binding edge, ruled registration records and graph-paper standings. Dark mode uses dark paper and light ink. Self-hosted Barlow Semi Condensed carries every name, value, control and explanation; Caveat is limited to short decorative notes and empty name prompts. Both families include their OFL 1.1 licenses. Dense dialogs, reports and arithmetic stay plain and untextured. The draft controls precede the team registration sheet; phone offers use two columns with the fifth spanning both. Tournament actions sit above reports, with compact standings directly below. Full standings show the latest four round scores with the opponent's current place above each score; archived reports use their own final standings. Written labels accompany trait symbols, W/D/L bars, form and fatigue colours.

| Path | Responsibility |
| --- | --- |
| `dist/index.html`, `dist/styles.css`, SVGs, `dist/fonts/` | Maintained browser shell, responsive presentation and local assets; retain font licenses. |
| `dist/app.js` | Thin entry point: connects theme controls, loads the catalogue, restores browser state, registers events and renders. |
| `dist/app-state.js`, `dist/app-theme.js`, `dist/app-markup.js`, `dist/app-ui.js` | Shared UI state, independent appearance preference and presentation helpers, with browser dialogs, notifications and the main render boundary in `app-ui.js`. |
| `dist/app-draft.js`, `dist/app-tournament.js`, `dist/app-planning.js` | Draft and squad views, live tournament/results views, and match preparation with full forecasts. Shared match, standings and story markup is in `app-reports.js`; independent report browsing is in `app-run-history.js`. |
| `dist/app-catalogue.js`, `dist/app-player-explorer.js`, `dist/app-guides.js` | Catalogue loading and snapshot/field reference views, canonical-person search and edition histories, and game/profile guides. Existing `app-catalogue.js` exports remain available. For the separate biography dialog, see [the data guide](data/README.md#player-biographies). |
| `dist/app-storage.js`, `dist/app-offline.js` | Browser saves, best-run persistence, portable backup controls and opt-in offline preparation. |
| `dist/app-actions.js`, `dist/app-events.js` | Draft/tournament actions, clipboard sharing and delegated browser events. |
| `dist/engine.js` | Stable public game API and Quick Sim orchestration. Internal `engine-*.js` modules separate catalogue indexes, rules identity, random streams, drafting, board arithmetic, reserve planning, fixtures, tournament actions and save validation; independent of DOM and database APIs. |
| `dist/trait-data.js`, `dist/traits.js`, `data/traits.md` | Sourced trait definitions and career records are separate from random assignment, context validation and pure matchup effects. `traits.js` retains the public exports; numerical effects are fictional game rules. |
| `dist/player-profile.js` | Style presets, stamina, form and consistency rules; pure game mechanics shared by user and opponent teams. |
| `dist/tournament-rules.js` | Shared 50-team field size used by catalogue selection and simulation. |
| `dist/rating-rules.js` | Shared pure rank mapping, cap, rating rules version and disclaimer. |
| `dist/tournament-story.js` | Pure player totals, round ranks and highlights derived from independent completed reports. |
| `dist/player-explorer.js` | Canonical-person indexing and accent-insensitive search across sampled editions. |
| `dist/browser-saves.js`, `dist/portable-save.js` | Serialized save coordination and validated portable game/report backups. |
| `dist/sw.js`, `scripts/browser-assets.mjs`, `scripts/offline-worker.mjs` | Opt-in, hash-verified offline release cohorts shared by every hosting target. |
| `dist/run-history.js` | Independent completed-run reports, top-three ranking, deduplication and history validation; no browser storage access. |
| `server/catalog-seed.mjs`, `server/catalog.mjs`, `server/all-time.mjs` | Pure source selection and identity crosswalks, shared atomic SQL import/query logic, and ranked all-time A/B rosters. `catalog.mjs` preserves the shared SQLite/D1 API. Node-only `catalog-source.mjs` shares source loading and release hashing between SQLite and the hosted seed build. |
| `server/sqlite.mjs`, `scripts/serve.mjs` | Local persistent database, migrations, seeding, read-only catalogue API and static assets. |
| `data/`, `scripts/ratings/` | Checked-in observations, source checksums, federation metadata and reproducible importers. |
| `backend/` | Isolated Sites Vinext/D1 adapter using the supplied Sites build integration. Existing browser modules stay framework independent. |
| `backend/db/schema.ts`, `drizzle/` | Drizzle schema and generated schema-only SQL migrations, snapshots and journal. |
| `scripts/build-hosted.mjs`, `.openai/hosting.json` | Hosted build and D1 binding; preserves the existing Site identity and browser source. |
| `scripts/build-pages.mjs`, `release/pages/` | Separate static build, exporting the canonical SQL catalogue as JSON with relative browser asset URLs; generated output is ignored by Git. |
| `scripts/build-static.mjs`, `scripts/build-cloudflare.mjs`, `release/cloudflare/` | Shared canonical export and independent Cloudflare Pages build; no runtime backend or npm dependencies. |
| `cloudflare/`, `scripts/package-cloudflare.py`, `docs/cloudflare-pages.md` | Cloudflare headers, root 404 page, isolated Wrangler configuration, reproducible Direct Upload ZIP and deployment guide. |
| `scripts/preview-pages.mjs`, `scripts/browser-pages-qa.mjs` | Static previews for both providers and focused browser release checks. |

The game moves through `draft` → `tournament` → `results`. UI actions update state through the engine and re-render. Quick Sim automates that same sequence through pure `completeDraft` and `quickSim` engine functions, committing the completed result to browser state only after success. Existing offer assignments and picked traits/profiles are retained. Saves use `11-0-0:save:v4` and carry catalogue, trait and profile rules versions; selected dialogs and views are transient. Teams retain their starting profiles, current form, consecutive-game streaks and persistent fatigue loads. Validation reconstructs form, load and rest history from recorded boards. There are no application accounts or remote game saves.

Personal records use a separate `11-0-0:best-runs:v1` local-storage key and retain at most three completed reports. They copy player editions, source links, profiles, final standings, all team scores and the user's 44 board reports; other teams' individual boards are omitted to keep storage small. Archived reports retain their catalogue/rules versions and remain readable independently of the current catalogue and active-save compatibility. They are reports, not resumable games. Reloading the same result does not duplicate it or change its recorded date. Unreadable history is backed up under `11-0-0:best-runs:v1:backup` before new records replace it; storage failures leave records available for the current tab and show a notice.

## Checks

```bash
npm run check
npm test
```

Parser regression checks require Python 3, also used by the source importer. Tests cover headerless FIDE files, long title fields, unknown birth years, persistent SQL data, source ordering, known USA rosters, unchanged ratings, the inclusive source-rating cutoff at 2700, source identity links, all-time A/B field selection, cross-year player uniqueness, complete five-player offers, 1,000 drafts, 100 tournaments, scoring, pairings, reproducibility, symmetric stamina/fatigue, trait/style effects, captain-free profiles and match modifiers, bounded form and consistency, forecast consistency and invalid saves. Browser QA also checks board swaps, stable fixtures, exact-slot reserve changes, native select controls and focus return, incompatible rating-rule save backups and independent archived-report preservation, system-theme following, keyboard toggling, saved appearance preferences, cross-tab updates, mobile theme controls, saved profiles, guide/source dialogs, forecasts, seeded opponent traits/profiles and preservation of legacy or malformed saves.

Static release tests compare exported JSON with the SQL API catalogue, verify complete browser assets and font licenses, preserve maintained source and persistent database bytes, and check reproducible rebuilds without stale files.

For a reproducible simulation investigation, run the read-only audit against an in-memory catalogue:

```bash
node scripts/audit-simulation.mjs --runs 200 --output /tmp/11-0-0-simulation-audit.json
```

This compares five drafting/rotation policies across 1,000 complete tournaments, probes substitution effects and checks probability arithmetic, colour allocation and fatigue. It changes no game rules, persistent database or browser saves. See the [original investigation](reports/simulation-audit-2026-10-20.md) and [follow-up fixes and measurements](reports/simulation-fixes-2026-10-20.md). The follow-up uses `--runs 100 --probe-seeds 10` (500 tournaments, 880 substitutions); `--skip-probes` is available for isolated balance experiments. Regenerate measurements after changing the engine or catalogue.

To diagnose strong squads and compare balance settings, run:

```bash
node scripts/audit-balance.mjs --runs 500 --workers 4 --baseline-ref 68a4ff6 --output /tmp/11-0-0-balance.json
```

This runs 6,000 complete tournaments: four fixed squads near 2700/2750/2800/2850, 500 paired seeds and three variants. `baseline` loads the recorded Git revision; `profiles` uses current profiles with Elo scale 400; `steeper` uses the same profiles with scale 320. Copies run in temporary directories against an in-memory catalogue, leaving the app, persistent database and saves untouched. `scripts/audit-modules.mjs` follows each revision’s relative module imports and re-exports so historical and current layouts are copied and hashed completely. Reports include exact four-board match forecasts, sampler calibration, modifier contributions, paired score differences, W–D–L distributions, titles, perfect runs and poor-run frequencies with confidence intervals. A poor run means at most 10 match points, the score of 2–6–3. Summed forecasts describe the opponents actually encountered; Swiss pairings and form adapt to results, so those sums are not unconditional tournament expectations.

Use `--cohorts 2800`, `--variants baseline,profiles`, `--offset 1000` or `--include-samples` for focused comparisons, fresh evaluation seeds or individual records. The four squads are explicit benchmarks, not representative samples of every squad with those ratings. Each variant records its field size; comparisons with older 32-team rules include the field expansion as well as balance changes. Runtime depends on the machine and worker count; the default performs thousands of tournaments. The [29 October balance evaluation](reports/simulation-balance-2026-10-29.md) records measurements across 2,750 tournaments under the then-current 50-team, era-balanced `olympiad-8` rules and earlier catalogue cutoff; earlier 32-team measurements are preserved in the [21 October report](reports/simulation-balance-2026-10-21.md). Reproduce those measurements at their recorded commits.

The dated [era-rating study](reports/era-ratings-2026-10-21.md) compared rank-based game balance with the evidence needed for move-based strength estimates. Era balance is now part of the main game, as requested, with no additional mode. Analysed strength remains research; no engine-derived historical Elo is claimed. Reproduce the descriptive study without changing the app or persistent database:

```bash
node scripts/audit-era-ratings.mjs --output /tmp/era-ratings.json
```

The [pre-1927 investigation](reports/pre-1927-2026-10-21.md) compares twelve original Chessmetrics/Edo tables, identifies rated candidate pools and explains affiliation, annual-period and duplicate-person requirements. The research remains a dated study. The playable Legends extension now uses 43 pinned Chessmetrics tables: January every two years from 1844–1926 plus June 1859, retaining the strongest forty distinct observed source editions in eight groups of five. `python -B scripts/import-legends.py` reproduces the source observations; `server/legends.mjs` selects the groups. These mixed-country groups infer no period affiliations and do not publish additional national top fives. Download the exact source files listed in its manifest, then reproduce the coverage study:

```bash
python -B scripts/research-early-history.py --source-dir .data/early-history-research --output /tmp/pre-1927.json
```

Optional browser QA, with the local app running:

```bash
npm install --no-save --package-lock=false playwright-core
PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/chromium node scripts/browser-qa.mjs
```

For focused comparisons, discovery, report and portable-save checks, run `node scripts/browser-improvements-qa.mjs`; for a full offline tournament and reloads, run `node scripts/browser-offline-qa.mjs`. Both accept `QA_URL`, `PLAYWRIGHT_MODULE` and `PLAYWRIGHT_CHROMIUM_PATH`. Override `QA_URL`, `QA_ARTIFACTS` or `PLAYWRIGHT_MODULE` if needed. When pointing `PLAYWRIGHT_MODULE` to a file path rather than an installed package name, point to `.../playwright-core/index.mjs`. Screenshots default to `/tmp/eleven-zero-zero-qa/screenshots`.

## Cloudflare Pages release

Run `npm run build:cloudflare`, then `npm run preview:cloudflare` to test the standalone site at http://localhost:4175/. The generated `release/cloudflare/` includes the canonical catalogue, browser assets, font licenses, Cloudflare headers and a custom 404 page. No runtime database is required.

Run `npm run package:cloudflare` to create `release/11-0-0-cloudflare.zip` for dashboard upload; packaging uses Python 3's standard library. [The Cloudflare guide](docs/cloudflare-pages.md) covers Git integration, manual upload, Wrangler, custom domains and browser checks. Preparation and local previews do not publish the site.

## GitHub Pages release

Run `npm run build:pages` to generate the static site in `release/pages/`, then `npm run preview:pages` to test it at http://localhost:4174/11-0-0/. The build exports the canonical catalogue through an in-memory SQLite database; the published game loads local JSON and needs no backend. Relative URLs support a repository subpath or a root domain with the same artifact.

[The release guide](docs/github-pages.md) covers local checks, GitHub setup, save migration boundaries and catalogue updates. The included GitHub Actions workflow validates pull requests and deploys successful pushes to `main` once Pages is enabled. This preparation does not publish anything by itself.

## Hosted database and build

The existing Sites deployment uses Cloudflare D1 through binding `DB`. Install the isolated hosting dependencies with `npm --prefix backend ci`, then run `npm run build`. The Sites workflow packages the generated Worker/assets and applies pending Drizzle schema migrations before deployment. On the first catalogue request for a release, an idempotent D1 data import publishes the complete roster and release marker in one transaction. No arbitrary SQL or import endpoint is exposed to browsers.

After changing `backend/db/schema.ts`, run `npm run db:generate`, review the generated SQL and commit the migration and metadata together. Applied migrations are immutable. Local SQLite and hosted D1 are separate databases seeded from the same checked-in sources. Restart the local server after a data import so its catalogue cache uses the new release.

## Contributing

Read [AGENTS.md](AGENTS.md). Split each task into focused, reviewable commits; keep implementation, relevant tests and accompanying docs together. Write messages as `action: message`, for example `add: import historical country-year rating snapshots`.

The [2024 Olympiad format](https://handbook.fide.com/files/handbook/Olympiad2024.pdf) inspires the eleven-round, four-board, one-reserve and 2/1/0 structure. This smaller 50-team simulation uses simplified Swiss matching and full Sonneborn–Berger, then board points, fixed roster seeding rating and ID as tiebreaks. The draft loop is inspired by [38–0–0](https://38-0-0.com/). This is an independent game, unaffiliated with FIDE or 38–0–0.
