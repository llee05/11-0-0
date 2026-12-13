# Notable-game source checks

The additions below extend `copy.playerRecords.notableGames` in `dist/content.js`. They cover six previously unrepresented world champions: Vassily Smyslov, Mikhail Botvinnik, Mikhail Tal, Tigran Petrosian, Boris Spassky and Bobby Fischer. Existing entries and their citations are retained.

Checked on 13 December 2026. Event, venue, year and game number follow OlimpBase's championship records. Each linked PGN was downloaded and checked for its date, White and Black headers, result, move count and final played move. Its result token agrees with the header and the corresponding match table. The application retains the existing year-only schema; exact dates below document the source check. Results are in White–Black order.

| Entry | Date | White | Black | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| `wch-1954-9` | 3 April 1954 | Vassily Smyslov | Mikhail Botvinnik | 1–0 | [OlimpBase match record](https://www.olimpbase.org/ind-wcc/wc1954-wch.html), [PGN](https://www.olimpbase.org/ind-wcc/games/wc1954-wch.pgn), [FIDE Museum's Smyslov profile](https://museum.fide.com/champions/vasily-smyslov) |
| `wch-1960-6` | 26 March 1960 | Mikhail Botvinnik | Mikhail Tal | 0–1 | [OlimpBase match record](https://www.olimpbase.org/ind-wcc/wc1960-wch.html), [PGN](https://www.olimpbase.org/ind-wcc/games/wc1960-wch.pgn) |
| `wch-1966-10` | 2 May 1966 | Tigran Petrosian | Boris Spassky | 1–0 | [OlimpBase match record](https://www.olimpbase.org/ind-wcc/wc1966-wch.html), [PGN](https://www.olimpbase.org/ind-wcc/games/wc1966-wch.pgn), [FIDE Museum's Petrosian profile](https://museum.fide.com/champions/tigran-petrosian) |
| `wch-1972-6` | 23 July 1972 | Bobby Fischer | Boris Spassky | 1–0 | [OlimpBase match record](https://www.olimpbase.org/ind-wcc/wc1972-wch.html), [PGN](https://www.olimpbase.org/ind-wcc/games/wc1972-wch.pgn), [ChessBase's game-six account and eyewitness move timings](https://en.chessbase.com/newsroom/post/50-years-ago-today-fischer-spassky-game-six?page=0) |

All three earlier matches took place in Moscow; the 1972 match took place in Reykjavík. The museum profiles identify the selected 1954 and 1966 games. The ChessBase account independently gives the 1972 game date, colours, complete moves and result. These sources support the recorded facts, without adding an assessment of the players' styles or claims about the accuracy of their play.

## Downloaded score checks

These SHA256 values identify the original downloaded bytes of each complete OlimpBase match PGN. The selected game's move-token count excludes its result token; it agrees with the PGN's `PlyCount`. These are transcription checks, not engine analysis or a legal-move audit. No moves or annotations are reproduced in the application.

| Match file | SHA256 | Selected game half-moves | Last played move |
| --- | --- | --- | --- |
| `wc1954-wch.pgn` | `184d3c5ec9d9f8292f39923f50f8d90e3672f21ed4409d56f46192ce4c105b74` | 49 | White's 25th move |
| `wc1960-wch.pgn` | `d7506bc41c2ca8b2422a660dbfe8209e8e5f5e422d9e8f65a98ad9eaccc11716` | 92 | Black's 46th move |
| `wc1966-wch.pgn` | `59be17f86f888dd123e10111899752607a87d0100c45007d0901068e3557848b` | 59 | White's 30th move |
| `wc1972-wch.pgn` | `1211a839c77370c5db2e430095a171fce57e6cd6bbee30663beea66aad92fb2e` | 81 | White's 41st move |

## Catalogue identities

The participants use existing canonical IDs: Smyslov `chessmetrics:123392`, Botvinnik `chessmetrics:15154`, Tal `historical:tal mikhail n`, Petrosian `historical:petrosian tigran`, Spassky `fide:600024` and Fischer `historical:fischer robert james`. They match both the catalogue and the existing biography records. The world champion Petrosian is separate from modern grandmaster Tigran L. Petrosian (`fide:13301616`). Fischer's display name follows the existing career record; the source PGN uses Robert James Fischer.
