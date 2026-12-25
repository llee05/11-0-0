// Match reveal controls. The completed game is saved before this view opens.
import { copy } from './content.js';
import { ui } from './app-state.js';
import { esc, scoreLabel, label } from './app-markup.js';
import { createMatchReveal, playReveal, revealView } from './match-reveal.js';

export function beginMatchReveal(match, context) {
  ui.reveal?.dispose();
  ui.reveal = playReveal(createMatchReveal(match, context), {
    automatic: !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches,
    onChange: updateMatchReveal,
  });
}

// Revealed results use the match report's win and loss colours.
const scoreClass = score => (score === 1 ? 'win' : score === 0 ? 'loss' : score === null ? '' : 'draw');

function boardNote(board, opponent) {
  return board.highlight && board.opponentHighlight === opponent ? board.highlight : '';
}

export function matchRevealMarkup() {
  const view = revealView(ui.reveal.state), message = announcement(view);
  return `<div class="content-wrap reveal-wrap"><section class="match-panel match-reveal" aria-labelledby="reveal-title">
    <div class="match-heading"><h1 id="reveal-title" tabindex="-1">${copy.reveal.title(ui.reveal.state.round)}</h1>
      <p class="reveal-progress" id="reveal-progress">${copy.reveal.progress(ui.reveal.state.revealed)}</p></div>
    <div class="reveal-matchup"><strong>${esc(ui.state.teamName)}</strong>
      <p class="reveal-score" id="reveal-score">${scoreLabel(view.points, view.otherPoints)}</p>
      <strong>${esc(ui.revealOpponent)}</strong></div>
    <p id="reveal-commentary" class="reveal-commentary" role="status" aria-atomic="true"><span class="reveal-message">${esc(message.play)}</span> <strong class="reveal-standing">${esc(message.standing)}</strong> <span class="sr-only">${esc(message.score)}</span></p>
    <div class="reveal-controls"><button class="primary-button" data-action="reveal-next" ${view.complete ? 'disabled' : ''}>${copy.reveal.next}</button>
    <button class="secondary-button" data-action="reveal-pause" ${view.complete ? 'disabled' : ''}>${ui.reveal.paused ? copy.reveal.resume : copy.reveal.pause}</button>
    <button class="secondary-button" data-action="reveal-skip" ${view.complete ? 'disabled' : ''}>${copy.reveal.skip}</button>
    <button class="primary-button" data-action="reveal-report" ${view.complete ? '' : 'disabled'}>${copy.reveal.report}</button></div>
    <ol class="reveal-boards">${view.boards.map(board => `<li data-reveal-board="${board.number}" class="${board.score === null ? '' : 'revealed'}"><span class="reveal-board-number">${copy.reveal.boardLabel(board.number)}</span>
      <div><strong>${esc(board.player)}</strong><small>${board.white ? copy.reveal.white : copy.reveal.black}<b data-own-note>${esc(boardNote(board, false))}</b></small></div>
      <span class="board-score ${scoreClass(board.score)}">${board.score === null ? copy.reveal.pending : scoreLabel(board.score, 1 - board.score)}</span><div><strong>${esc(board.opponent)}</strong><small>${board.white ? copy.reveal.black : copy.reveal.white}<b data-other-note>${esc(boardNote(board, true))}</b></small></div></li>`).join('')}</ol>
    <p class="planning-note">${copy.reveal.help}</p>
    </section></div>`;
}

function announcement(view) {
  // Only the last board may disclose rank. Keep the running score in speech
  // without repeating the large score above the commentary on screen.
  const standing = view.complete ? ui.reveal.state.finish : '';
  const play = standing && view.commentary.endsWith(standing)
    ? view.commentary.slice(0, -standing.length).trimEnd() : view.commentary;
  return {play, standing, score: copy.reveal.score(label(view.points), label(view.otherPoints))};
}

export function updateMatchReveal() {
  const root = document.querySelector('.match-reveal');
  if (!ui.reveal || !root) return;
  const view = revealView(ui.reveal.state);
  root.querySelector('#reveal-score').textContent = scoreLabel(view.points, view.otherPoints);
  root.querySelector('#reveal-progress').textContent = copy.reveal.progress(ui.reveal.state.revealed);
  // Keep the live region and controls mounted across updates for speech and focus.
  const live = root.querySelector('#reveal-commentary'), message = announcement(view);
  for (const [selector, text] of [
    ['.reveal-message', message.play], ['.reveal-standing', message.standing], ['.sr-only', message.score],
  ]) {
    const part = live.querySelector(selector);
    if (part.textContent !== text) part.textContent = text;
  }
  for (const board of view.boards) {
    const row = root.querySelector(`[data-reveal-board="${board.number}"]`);
    row.classList.toggle('revealed', board.score !== null);
    row.querySelector('[data-own-note]').textContent = boardNote(board, false);
    row.querySelector('[data-other-note]').textContent = boardNote(board, true);
    const score = row.querySelector('.board-score');
    score.className = `board-score ${scoreClass(board.score)}`;
    score.textContent = board.score === null
      ? copy.reveal.pending : scoreLabel(board.score, 1 - board.score);
  }
  const pause = root.querySelector('[data-action="reveal-pause"]');
  pause.textContent = ui.reveal.paused ? copy.reveal.resume : copy.reveal.pause;
  const focused = root.contains(document.activeElement) ? document.activeElement : null;
  for (const action of ['next', 'pause', 'skip'])
    root.querySelector(`[data-action="reveal-${action}"]`).disabled = view.complete;
  const report = root.querySelector('[data-action="reveal-report"]');
  report.disabled = !view.complete;
  if (view.complete && focused?.disabled)
    report.focus({preventScroll: true});
}

export function endMatchReveal() {
  ui.reveal?.dispose();
  ui.reveal = null;
  ui.revealOpponent = '';
}
