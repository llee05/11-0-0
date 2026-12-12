// Comparison selection is transient DOM state; the archive and active game stay untouched.
import { copy } from './content.js';
import { ui } from './app-state.js';
import { modal } from './app-ui.js';
import { esc, label, playerOrigin, traitBadge } from './app-markup.js';
import { styleById } from './player-profile.js';
import { compareRunReports } from './run-comparison.js';
import { difficultyId } from './tournament-difficulties.js';

const text = copy.runComparison;
const date = value => new Date(value).toLocaleString();
const value = item => item === null ? text.unavailable : esc(item);
const load = item => item === null ? text.unavailable : `${item}/100`;
const metric = (name, item) => `<div><dt>${esc(name)}</dt><dd>${item}</dd></div>`;
const runLabel = run => text.option(run.teamName, copy.difficulty.names[difficultyId(run.difficulty)],
  copy.replay.formats[run.format ?? 'swiss'], run.seed, date(run.completedAt), run.summary.mp, run.rank);

function selector(runs, selected, other, side) {
  return `<label for="compare-run-${side}">${text.sides[side]}</label><select id="compare-run-${side}" data-run-comparison>${
    runs.map(run => `<option value="${esc(run.id)}"${run.id === selected ? ' selected' : ''}${run.id === other ? ' disabled' : ''}>${esc(runLabel(run))}</option>`).join('')
  }</select>`;
}

function overview(run, side) {
  return `<article class="run-compare-card"><span>${text.sides[side]}</span><h3>${esc(run.teamName)}</h3>
    <dl class="run-compare-metadata">${[
      [text.metadata.difficulty, esc(copy.difficulty.names[run.difficulty])],
      [text.metadata.format, esc(copy.replay.formats[run.format])],
      [text.metadata.seed, run.seed], [text.metadata.fieldSize, run.fieldSize],
      [text.metadata.mode, text.modes[run.mode]], [text.recorded, esc(date(run.completedAt))],
      ...(run.dailyDate ? [[copy.replay.daily, esc(run.dailyDate)]] : []),
      [text.finish, esc(text.place(run.rank, run.fieldSize))],
      [text.matchRecord, esc(text.record(run.summary))],
      [text.matchPoints, `${run.summary.mp} / 22`], [text.boardPoints, `${label(run.summary.bp)} / 44`],
      [text.sb, label(run.summary.sb)],
    ].map(([name, item]) => metric(name, item)).join('')}</dl>
    <details><summary>${text.versions}</summary><dl class="run-compare-metadata">${[
      [text.metadata.rulesVersion, esc(run.rulesVersion)],
      [text.metadata.catalogueRelease, esc(run.catalogueRelease)],
      [text.metadata.ratingRules, run.ratingRules ? esc(run.ratingRules) : text.sourceRatings],
    ].map(([name, item]) => metric(name, item)).join('')}</dl></details>
    <button class="text-button" data-action="run-details" data-id="${esc(run.id)}">${text.openReport}</button></article>`;
}

function playerCard(player, shared, ratingRules) {
  return `<article class="run-compare-player"><h4>${esc(player.flag)} ${esc(player.name)}</h4>
    <p>${esc(playerOrigin(player))} ${player.year} · ${player.finalBoard === null ? text.finalReserve : text.finalBoard(player.finalBoard)}</p>
    ${shared ? `<p class="run-compare-note">${text.sharedPlayer}</p>` : ''}
    ${traitBadge(player, player.trait)}<p>${esc(styleById(player.profile.style).name)} · ${esc(text.profile(player.profile.stamina, player.profile.consistency))}</p>
    <dl class="run-compare-metadata">${[
      [text.sourceRating, esc(player.rawRating ?? player.rating)],
      ...(ratingRules ? [[text.gameRating, player.rating]] : []),
      [text.boardPoints, `${label(player.points)} / ${player.games}`],
      [text.boardRecord, esc(text.record(player))], [text.rests, player.rests],
      [text.expectation, player.expected === null ? text.unavailable : player.expected.toFixed(2)],
      [text.finalLoad, load(player.load)], [text.peakLoad, load(player.peakRecordedLoad)],
    ].map(([name, item]) => metric(name, item)).join('')}</dl>
    <a href="${esc(player.source.url)}" target="_blank" rel="noopener">${esc(text.source(player.source.date))}</a>
    <details><summary>${text.usage}</summary><table><caption>${esc(text.playerHistory(player.name))}</caption><thead><tr>${
      [text.round, text.board, text.score, text.loadChange].map(heading => `<th scope="col">${heading}</th>`).join('')
    }</tr></thead><tbody>${player.history.map(row => `<tr><th scope="row">${row.round}</th><td>${row.board ?? text.rest}</td><td>${row.score === null ? text.noGame : label(row.score)}</td><td>${
      row.board === null ? text.unavailable : text.loads(value(row.beforeLoad), value(row.afterLoad))
    }</td></tr>`).join('')}</tbody></table></details></article>`;
}

function roundCard(run, round, side) {
  const player = id => run.players.find(player => player.id === id).name;
  return `<article class="run-compare-card"><h4>${text.sides[side]} · ${esc(run.teamName)}</h4>
    <p>${esc(text.against(round.opponent.flag, round.opponent.name))}</p>
    <p><strong>${text.results[round.result]} · ${label(round.points)} – ${label(4 - round.points)}</strong></p>
    <p>${esc(text.roundPoints(round.matchPoints, round.totalMatchPoints))}</p>
    <p>${esc(text.resting(round.resting.map(player).join(', ')))}</p>
    <ol class="run-compare-lineup" aria-label="${text.boardOrder}">${round.boards.map(board => `<li>${esc(player(board.id))}</li>`).join('')}</ol>
    <button class="text-button" data-action="run-round" data-id="${esc(run.id)}" data-round="${round.round}">${esc(text.openRound(round.round))}</button></article>`;
}

export function runComparisonMarkup(archive, left, right) {
  const { runs, differences } = compareRunReports(left, right);
  return `<div class="run-comparison"><button class="text-button" data-action="history">${text.back}</button>
    <h2 id="dialog-title">${text.title}</h2><p class="dialog-lead">${text.help}</p>
    <div class="run-compare-grid run-compare-selectors">${runs.map((run, index) => `<div>${selector(archive, run.id, runs[1 - index].id, index)}</div>`).join('')}</div>
    ${differences.length ? `<p class="run-compare-note">${esc(text.differences(differences.map(key => text.metadata[key]).join(', ')))}</p>` : ''}
    <section aria-labelledby="compare-results"><h3 id="compare-results">${text.resultsTitle}</h3><div class="run-compare-grid">${runs.map(overview).join('')}</div></section>
    <section aria-labelledby="compare-squads"><h3 id="compare-squads">${text.squads}</h3><p>${text.ratingHelp}</p><p>${text.fatigueHelp}</p><p>${text.forecastHelp}</p>
      <div class="run-compare-grid">${runs.map((run, side) => `<section aria-labelledby="compare-squad-${side}"><h4 id="compare-squad-${side}">${text.sides[side]} · ${esc(run.teamName)}</h4>${
        run.players.map(player => playerCard(player, runs[1 - side].players.some(other => other.personId === player.personId), run.ratingRules)).join('')
      }</section>`).join('')}</div></section>
    <section aria-labelledby="compare-rounds"><h3 id="compare-rounds">${text.rounds}</h3>${runs[0].rounds.map((round, index) => `<section aria-labelledby="compare-round-${round.round}"><h4 id="compare-round-${round.round}">${text.roundNumber(round.round)}</h4><div class="run-compare-grid">${runs.map((run, side) => roundCard(run, run.rounds[index], side)).join('')}</div></section>`).join('')}</section>
    <button class="primary-button" data-action="close">${text.close}</button></div>`;
}

export function runComparison(leftId, rightId) {
  if (ui.bestRuns.length < 2) return;
  const left = ui.bestRuns.find(run => run.id === leftId) ?? ui.bestRuns[0];
  const right = ui.bestRuns.find(run => run.id === rightId && run.id !== left.id) ?? ui.bestRuns.find(run => run.id !== left.id);
  modal(runComparisonMarkup(ui.bestRuns, left, right), true);
}
