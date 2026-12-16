// Presentation of an already-computed match. No simulation, storage or DOM access.
import { copy } from './content.js';
import { ROUND_COUNT } from './engine-rules.js';
import { decidingBoard, finalRoundStakes, finalRoundTarget } from './tournament-story.js';

export function createMatchReveal(match, {round = 1, tiedOnMatchPoints = false, before, after} = {}) {
  const opponent = match.a === 'YOU' ? match.b : match.a;
  const target = round === ROUND_COUNT && before ? finalRoundTarget(before, opponent) : null;
  const finish = after ? standingNote(before, after, round) : '';
  return {match: structuredClone(match), round, tiedOnMatchPoints, target, finish, revealed: 0};
}

function standingNote(before, after, round) {
  const notes = copy.reveal, rank = after.findIndex(team => team.id === 'YOU') + 1;
  const own = after[rank - 1], previous = round > 1 && before ? before.findIndex(team => team.id === 'YOU') + 1 : 0;
  const place = previous && previous !== rank ? notes.moved(previous, rank) : notes.position(rank);
  const title = round === ROUND_COUNT && rank === 1 ? (own.w === ROUND_COUNT ? notes.perfect : notes.champions) : '';
  return [notes.standing(place, own.mp), title].filter(Boolean).join(' ');
}

// Highlight a winner with at most a one-in-five forecast who was also
// less likely to win than the opponent. A high draw chance alone is insufficient.
function upsetOdds(board) {
  if (board.score === 0.5 || !board.probabilities) return null;
  const {win, loss} = board.probabilities, chance = board.score ? win : loss;
  if (!(chance <= 0.2 && chance < (board.score ? loss : win))) return null;
  return Math.round(chance * 100) || '<1';
}

export function nextReveal(reveal) {
  return {...reveal, revealed: Math.min(reveal.revealed + 1, reveal.match.boards.length)};
}

export function skipReveal(reveal) {
  return {...reveal, revealed: reveal.match.boards.length};
}

export function revealView(reveal) {
  const us = reveal.match.a === 'YOU';
  const decision = decidingBoard(reveal.match, reveal.revealed);
  const boards = reveal.match.boards.map((board, i) => {
    const score = i < reveal.revealed ? (us ? board.score : 1 - board.score) : null;
    const odds = score === null ? null : upsetOdds(board);
    const result = decision?.number === i + 1 ? decision.result : null;
    const note = {win: copy.reveal.winsMatch, loss: copy.reveal.losesMatch, draw: copy.reveal.drawnMatch}[result];
    return {
      number: i + 1,
      player: (us ? board.a : board.b).name,
      opponent: (us ? board.b : board.a).name,
      white: us ? board.white : !board.white,
      score,
      highlight: [odds && copy.reveal.upsetOdds(odds), note].filter(Boolean).join(' · '),
      opponentHighlight: score === 0 || result === 'loss',
    };
  });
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
  if (!reveal.revealed) return reveal.target ? finalRoundStakes(reveal.target) : copy.reveal.opening;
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
  const odds = upsetOdds(board);
  let context;
  if (!remaining) {
    const before = points - score;
    context = copy.reveal.final[points > 2 ? 'win' : points === 2 ? 'draw' : 'loss'];
    if (before <= 2 && before + 1 >= 2) context = `${copy.reveal.lastBoard} ${context}`;
    if (reveal.tiedOnMatchPoints) context += ` ${reveal.finish ? copy.reveal.pointsTie : copy.reveal.tiebreak}`;
    if (reveal.finish) context += ` ${reveal.finish}`;
  } else if (points > 2) context = copy.reveal.secured;
  else if (other > 2) context = copy.reveal.conceded;
  else if (remaining === 1) {
    context = points === 1.5 ? copy.reveal.lastLevel
      : points === 2 ? copy.reveal.lastAhead : copy.reveal.lastBehind;
    const target = reveal.target;
    if (target?.perfect || target?.required) {
      const needed = (target.perfect || target.required === 2 ? 2.5 : 2) - points;
      if (needed === 0.5 || needed === 1)
        context = (target.perfect ? copy.reveal.lastPerfect : copy.reveal.lastTitle)(needed === 0.5);
    }
  } else context = points === other ? copy.reveal.level
    : points > other ? copy.reveal.ahead : copy.reveal.behind;
  return [outcome, odds && copy.reveal.odds(odds), context].filter(Boolean).join(' ');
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
