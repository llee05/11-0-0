// Presentation of an already-computed match. No simulation, storage or DOM access.
import { copy } from './content.js';

export function createMatchReveal(match, {round = 1, tiedOnMatchPoints = false} = {}) {
  return {match: structuredClone(match), round, tiedOnMatchPoints, revealed: 0};
}

export function nextReveal(reveal) {
  return {...reveal, revealed: Math.min(reveal.revealed + 1, reveal.match.boards.length)};
}

export function skipReveal(reveal) {
  return {...reveal, revealed: reveal.match.boards.length};
}

export function revealView(reveal) {
  const us = reveal.match.a === 'YOU';
  const boards = reveal.match.boards.map((board, i) => ({
    number: i + 1,
    player: (us ? board.a : board.b).name,
    opponent: (us ? board.b : board.a).name,
    white: us ? board.white : !board.white,
    score: i < reveal.revealed ? (us ? board.score : 1 - board.score) : null,
  }));
  const points = boards.reduce((sum, board) => sum + (board.score ?? 0), 0);
  const remaining = boards.length - reveal.revealed;
  return {
    boards, points, otherPoints: reveal.revealed - points, remaining,
    complete: remaining === 0,
    // Pacing depends only on results already shown, never the hidden outcome.
    delay: remaining === 1 && points <= 2 && points + remaining >= 2 ? 3200 : 1800,
    commentary: revealCommentary(reveal),
  };
}

export function revealCommentary(reveal) {
  if (!reveal.revealed) return copy.reveal.opening;
  const {match, revealed} = reveal, us = match.a === 'YOU';
  const board = match.boards[revealed - 1], own = us ? board.a : board.b,
    opponent = us ? board.b : board.a, score = us ? board.score : 1 - board.score;
  const points = match.boards.slice(0, revealed).reduce((sum, b) => sum + (us ? b.score : 1 - b.score), 0);
  const other = revealed - points, remaining = match.boards.length - revealed;
  const gap = Math.round(opponent.baseRating - own.baseRating);
  const outcome = score === 1 && gap >= 100
    ? copy.reveal.upset(revealed, own.name, gap)
    : score === 0 && gap <= -100
      ? copy.reveal.reverseUpset(revealed, opponent.name, -gap)
      : copy.reveal.board[score](revealed, own.name, (reveal.round + revealed) % 2);
  let context;
  if (!remaining) {
    const before = points - score;
    context = copy.reveal.final[points > 2 ? 'win' : points === 2 ? 'draw' : 'loss'];
    if (before <= 2 && before + 1 >= 2) context = `${copy.reveal.lastBoard} ${context}`;
    if (reveal.tiedOnMatchPoints) context += ` ${copy.reveal.tiebreak}`;
  } else if (points > 2) context = copy.reveal.secured;
  else if (other > 2) context = copy.reveal.conceded;
  else if (remaining === 1) {
    context = points === 1.5 ? copy.reveal.lastLevel
      : points === 2 ? copy.reveal.lastAhead : copy.reveal.lastBehind;
  } else context = points === other ? copy.reveal.level
    : points > other ? copy.reveal.ahead : copy.reveal.behind;
  return `${outcome} ${context}`;
}

// A small cancellable clock shared by automatic reveal and manual controls.
// Injectable timers let tests cover skip/pause/disposal without wall-clock waits.
export function playReveal(initial, {
  automatic = true, onChange = () => {}, setTimer = setTimeout, clearTimer = clearTimeout,
} = {}) {
  let state = initial, paused = !automatic, timer = null, disposed = false;
  function cancel() {
    if (timer !== null) clearTimer(timer);
    timer = null;
  }
  function schedule() {
    cancel();
    if (!disposed && !paused && !revealView(state).complete)
      timer = setTimer(() => change(nextReveal(state)), revealView(state).delay);
  }
  function change(next) {
    if (disposed) return;
    state = next;
    schedule();
    onChange();
  }
  const playback = {
    get state() { return state; },
    get paused() { return paused; },
    next() { change(nextReveal(state)); },
    skip() { change(skipReveal(state)); },
    setPaused(value) {
      if (disposed) return;
      paused = value;
      schedule();
      onChange();
    },
    dispose() { disposed = true; cancel(); },
  };
  schedule();
  return playback;
}
