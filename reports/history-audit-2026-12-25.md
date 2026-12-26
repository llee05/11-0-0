# History audit, 25 December 2026

This audit continues the [25 December data audit](data-audit-2026-12-25.md) from PR #28. It checks the 116 career-trait rationales against the pages they cite, then the biography records, Olympiad appearances and player-facing commentary. Every change below cites a page that was fetched and read during the audit. Where a record could not be verified, it is listed as flagged and left unchanged.

The audit changes text and citations only. No trait assignment, rating, profile preset, catalogue row or simulation rule changed. The rules fingerprint (`career-traits-7/squad-profiles-4/olympiad-9/competitive-draft-2/era-balanced-1`), the ruleset guard and the catalogue release are unchanged, so existing saves and recorded runs are unaffected.

## Method

- **Rationales.** Each of the 93 distinct cited URLs was fetched once on 25 December 2026 and stored with its SHA-256 outside the repository. Pages that refused automated clients or had been removed were read through Internet Archive copies. Each rationale was then compared sentence by sentence with the page text. A rationale counts as supported only if the page itself makes the claim, not a related page or general knowledge.
- **Biographies.** Every cited Wikipedia revision (116 permanent links) was fetched. A script compared each stored birth date, death date, peak rating and peak date, and every year named in an achievement, with the text of its cited revision. The dates the earlier audit had flagged were checked against primary sources.
- **Olympiads.** All 93 cited OlimpBase player pages were fetched again and re-extracted with `scripts/import-biography-olympiads.py`. The extracted appearances were compared with the stored records.
- **Writing.** The seven supplementary style notes (`copy.playerRecords.styles`) and the match-reveal commentary (`copy.reveal`) were reread against `WRITING_STYLE.md` and their sources.

## Results at a glance

| Check | Checked | Result |
| --- | --- | --- |
| Career-trait rationales | 116 | 108 unchanged; 8 corrected (5 reworded, 4 dead links replaced; Li Chao had both) |
| Rationale citations | 93 URLs | 89 reachable, directly or through an archive; 4 dead links replaced |
| Biography dates, peaks and achievement years | 116 records | 1 achievement corrected; 3 dates given primary sources; 1 missing date added |
| Olympiad appearances | 93 OlimpBase pages | All stored appearances match the live pages |
| Supplementary style notes | 7 | All facts supported; 7 tightened, with sourced detail replacing generic sentences |

## Rationale corrections

The trait and its numbers are unchanged in every case. Only the rationale text, or its link, changed. The matching biography style records in `dist/player-bios-data.js` hold the same text, and a new test keeps the two identical.

| Player | Problem | Correction and evidence |
| --- | --- | --- |
| Li Chao | The cited ChessBase India link returns 404. The article, [now at a new address](https://chessbase.in/news/How-Kevin-Goh-Wei-Ming-became-a-Grandmaster), mentions Li Chao only as Kevin Goh's opponent: "my win against GM Li Chao with Black, my only win against a 2700+ player" (2012 Asian Team Championship). It says nothing about his style or preparation. | The link now points to the live article. The rationale states what the interview shows and that no published style assessment was found. See flagged items. |
| Garry Kasparov | The FIDE museum page has no text about opening innovations or preparation. | The rationale now quotes Carlsen from that page: Kasparov "could find ideas that nobody else could." It calls the opening-innovator trait a game interpretation. |
| Maxime Vachier-Lagrave | The Q&A never calls his repertoire deep. It says his narrow Black repertoire was "un choix délibéré" and that "la Najdorf et la Grünfeld vont rester mes armes principales". | The rationale now reports those two statements. |
| Vugar Gashimov | The astrakhan2010.fide.com page returns 404. | The link now points to the [Internet Archive copy of 26 May 2010](https://web.archive.org/web/20100526004035/http://astrakhan2010.fide.com/11th-round-press-conferences-2.html), where Ponomariov says: "Vugar is a bit one-sided player – he always plays Modern Benoni against 1.d4." The rationale is unchanged. |
| Jan-Krzysztof Duda | The interview does not support "deliberately maintaining a broad repertoire". Duda says that with Black he plans "the same repertoire for everyone". | The rationale now reports what he says: he needs variety in his work, spends about 80% of his training on openings and chose the Dragon against So as a surprise. It calls the opening-chameleon trait a game interpretation. |
| Vidit Gujrathi | The rationale credited IM Sagar Shah, but Aditya Pai wrote the article. Shah ran the blindfold session it reports. | The rationale credits ChessBase's introduction ("known for his thorough opening preparation and solid style") and names Shah's session correctly. |
| Nigel Short | The ECF Yearbook 2025 PDF link returns 404. | The link now points to the [Internet Archive copy of 4 August 2025](https://web.archive.org/web/20250804021056/https://www.englishchess.org.uk/wp-content/uploads/2025/06/Yearbook-2025-complete-compressed.pdf). Pages 182–184 hold the profile: "Nigel's chess style is universal ... but he appears more comfortable in attacking positions." |
| John Nunn | The MIT Press Bookstore page refuses automated clients and has no archive copy. | The link now points to the [archived Gambit publisher page](https://web.archive.org/web/20260120233616/http://www.gambitbooks.com/books/Grandmaster_Chess_Move_by_Move.html) for the same book: "Nunn has a direct aggressive style." The rationale is unchanged. |

Svidler and Radjabov were first marked for rewording, but a second reading found both claims on their pages. Svidler: "at around 13-14 I made a decision that I needed a more stable opening repertoire for Black". Radjabov: "The King's Indian is a specialty of Igor-Alexandre and me." Their rationales are unchanged.

## Biography corrections

| Player | Field | Change | Source |
| --- | --- | --- | --- |
| Boris Avrukh | Birth date 1978-02-10 | Added a primary source for the date the earlier audit flagged. | [Biel 2007 official booklet](https://www.bielchessfestival.ch/dam/jcr:8b4c0277-6fa6-4993-820c-1435614cd8df/2007b_gmt_bio_en.pdf): "10.2.1978 in Karaganda" |
| Maxime Vachier-Lagrave | Birth date 1990-10-21 | Added a primary source. | [His own site](https://www.mvlchess.com/en/biography/): "born on October the 21st in Nogent-sur-Marne" |
| Dawid Janowski | Birth date 1868-05-25 | Added a source for the standard date. | [Edward Winter](https://www.chesshistory.com/winter/extra/janowsky.html), citing the Teplitz-Schönau 1922 tournament book: "geb. am 25. Mai 1868" |
| Ilia Smirin | Birth date (missing) | Added 1968-01-12. Player records now show his age on each source date. | [Russian Chess Federation](https://ruchess.ru/en/persons_of_day/ilia_smirin/), already cited for his trait: "born on the 12th of January 1968 in Vitebsk" |
| Isaac Boleslavsky | Achievement "Ukrainian champion, 1938 and 1939" | Now "1938–1940". | [Russian Chess Federation](https://www.ruchess.ru/en/persons_of_day/isaac_boleslavsky/), the trait source: "At the end of 1940 he won the Ukrainian Championship for the third consecutive year." The Wikipedia revision covers only 1938 and 1939. |

Spot checks of other records (Capablanca, Tal, Kasparov, Carlsen, Anand, Erigaisi, Onischuk, Short, Bu, van Wely, Motylev, Pelletier) found them consistent with their sources. The Biel 2007 booklet also confirms the birth dates and early careers of Bu, van Wely, Onischuk, Motylev and Pelletier.

## Flagged but unchanged

These need a source or a decision that this audit could not provide.

- **Li Chao's attacking trait has no supporting source.** Li Chao is inside the 2750 coverage floor, which requires a career trait. AGENTS.md forbids inventing one from rating alone. No reliable published assessment of his style was found, only a low-quality profile site and a blog. The rationale now says so. Changing the trait would need `career-traits-8` and save handling, so it is left for a captain decision.
- **Dmitry Jakovenko's birth date.** The record gives 29 June 1983 from Wikipedia. The Russian Chess Federation [marks him as person of the day on 28 June](https://ruchess.ru/en/persons_of_day/dmitry_jakovenko/), and OlimpBase gives both 19 and 28 June. With no primary record, the date is unchanged.
- **Samuel Reshevsky's birth date** stays absent. Published dates still conflict.
- **Boris Spassky's January 1971 peak** still depends on whether that list counts as official. OlimpBase's player page redirects inconsistently and could not settle it.
- **Hikaru Nakamura.** The citation is a publisher record for a print book. The chapter and page cannot be checked online, and the rationale already says so.
- **Matthias Blübaum.** His [Candidates 2026 profile](https://candidates2026.fide.com/about) supports the rationale ("Known for his positional understanding and resilience"). The same profile wrongly gives his federation as the Netherlands and calls him the 2025 Grand Swiss winner. The game does not reproduce either error.
- **Pages read through archives.** These cited pages are still published but refuse automated clients or render without text. Each was read through an Internet Archive copy and supports its rationale. The links are unchanged. Affected: New in Chess (Shirov, Timman), Quality Chess excerpts (Nimzowitsch; Gelfand and Morozevich), Scribd (Réti), US Chess (Evans on Reshevsky; Shankland) and NDTV (Negi).

## Writing changes

The supplementary style notes kept their sources, but some closing sentences summarised in general terms instead of reporting the source. Each now ends with a detail from its cited page.

| Player | Before | After |
| --- | --- | --- |
| Capablanca | "His reputation for clarity rests on the handling of the pieces and the conversion of advantages, as well as on combinations." | "...Tal said that everyone who hopes to reach the top tries to learn from his subtle technique." |
| Alekhine | "...so the combinations were part of a broader plan rather than an obligation to attack at every turn." | "During these combinations, Euwe added, Alekhine never lost sight of simplifications that could reach a favourable or won ending." |
| Tal | "His willingness to enter positions that were difficult to calculate put practical demands on the defender." | "Spassky recalled telling him during analysis that his sacrifices did not work; Tal answered that he knew, but wanted to play them." |
| Kramnik | "The account gives a more precise picture than treating every quiet position as cautious play." | "He said he enjoyed pure positional games as much as complicated ones, and valued the quality of play over its style..." |
| Carlsen | "...rather than a reliance on opening preparation alone." | "Peter Heine Nielsen notes that thousands of fast online games went together with careful study of the classics." |

Karpov's and Kasparov's notes were tightened the same way, using Karpov's "I'm fighter ... I don't give up" and Kasparov's own maxims on tension and the attacker's advantage.

The board-reveal upset lines read awkwardly with the number in front ("wins against a 120-point higher game rating"). They now read "beats an opponent whose game rating is 120 points higher" and "wins despite a game rating 120 points lower". The save-recovery notice said "The game rules or archive have changed". The interface never calls the catalogue an archive, so it now says "player catalogue".

## Validation

- `tests/player-biography.test.mjs` now checks that every rationale matches its biography style record and cites the same URL, that the four removed links are gone, that Li Chao's rationale makes no claim about his style, and the five biography corrections.
- `tests/match-reveal.test.mjs` follows the new upset wording.
- `tests/refactor-fixtures.json` was regenerated with the documented capture command. Only the career-source and traits-guide hashes changed. `node scripts/ruleset-guard.mjs` matches the unchanged guard.
- The corrected style tabs, Smirin's record header and the upset commentary were checked in the running game at 1280 × 900 and 390 × 844, against a server built from the coordinator commit.
