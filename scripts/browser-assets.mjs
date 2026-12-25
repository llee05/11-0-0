// Explicit browser assets shared by static packaging and offline integrity manifests.
import {PLAYER_BIOS} from '../dist/player-bios-data.js';
const portraits=[...new Set(Object.values(PLAYER_BIOS.players).flatMap(locales=>
  Object.values(locales).flatMap(record=>record.portrait ? [record.portrait.path] : [])))].sort();
export const BROWSER_ASSETS=[
  'app.js','content.js','app-leaderboard.js','leaderboard-client.js','ranked-run.js','ranked-protocol.js','match-reveal.js','app-reveal.js','player-biography.js','player-bios-data.js','player-records.js',
  'app-state.js','app-theme.js','app-storage.js','app-offline.js','app-ui.js','app-draft.js',
  'app-markup.js','app-player-explorer.js','app-guides.js','app-reports.js','app-run-history.js','app-tournament.js','app-catalogue.js','app-planning.js','app-actions.js','app-events.js',
  'tournament-difficulties.js','tournament-formats.js','engine.js','engine-rules.js','engine-random.js','engine-catalogue.js','engine-match.js','engine-draft.js','engine-planning.js','engine-fixtures.js','engine-tournament.js','engine-save.js','tournament-rules.js','rating-rules.js','traits.js','trait-data.js','player-profile.js',
  'career.js','app-replay.js','run-history.js','run-comparison.js','app-run-comparison.js','run-comparison.css','tournament-story.js','player-explorer.js','browser-saves.js','portable-save.js','squad-strategy.js',
  'styles.css','favicon.svg','king.svg','knight.svg',
  ...portraits,
  'fonts/BarlowSemiCondensed-Bold.ttf','fonts/BarlowSemiCondensed-Medium.ttf','fonts/BarlowSemiCondensed-OFL.txt','fonts/BarlowSemiCondensed-Regular.ttf','fonts/BarlowSemiCondensed-SemiBold.ttf','fonts/Caveat-OFL.txt','fonts/Caveat-VF.ttf',
  'fonts/ScorebookSymbols.ttf','fonts/NotoFlags.ttf','fonts/Noto-OFL.txt',
  'result-card.js','app-result-card.js',
];
