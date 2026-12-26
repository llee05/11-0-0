import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import {
  configureCatalogue, initialState, completeDraft, random, startTournament,
  simulateRound, validSave, restoreSave,
} from '../dist/engine.js';
import {createMatchReveal, nextReveal, skipReveal, revealView, playReveal} from '../dist/match-reveal.js';
import {ui} from '../dist/app-state.js';
import {beginMatchReveal, matchRevealMarkup, updateMatchReveal, endMatchReveal} from '../dist/app-reveal.js';

const db = openDatabase(':memory:');
configureCatalogue(await readCatalogue(db));
db.close();

function match(scores, side = 'a') {
  return {
    a: side === 'a' ? 'YOU' : 'OTHER', b: side === 'b' ? 'YOU' : 'OTHER',
    boards: scores.map((score, i) => ({
      a: {name: `A${i + 1}`, baseRating: 2700, rating: 2800},
      b: {name: `B${i + 1}`, baseRating: 2700, rating: 2600},
      score: side === 'a' ? score : 1 - score, white: i % 2 === 0,
    })),
  };
}

function clock() {
  const timers = new Map(); let id = 0;
  return {
    timers,
    setTimer(callback, delay) {timers.set(++id, {callback, delay}); return id;},
    clearTimer(timer) {timers.delete(timer);},
    tick() {
      const [key, timer] = timers.entries().next().value;
      timers.delete(key); timer.callback(); return timer.delay;
    },
  };
}

test('fixed-seed round reports reveal in board order with instant results and compatible saves', () => {
  for (const seed of [0, 831, 20261211]) {
    const draft = completeDraft(initialState(), random(seed));
    let tournament = startTournament(draft.squad, draft.teamName, seed, draft.traits, draft.profiles);
    for (let round = 1; round <= 11; round++) {
      tournament = simulateRound(tournament);
      const completed = {...draft, phase: round === 11 ? 'results' : 'tournament', tournament};
      const original = JSON.stringify(completed);
      const report = tournament.rounds.at(-1).find(m => m.a === 'YOU' || m.b === 'YOU');
      const us = report.a === 'YOU';
      let reveal = createMatchReveal(report, {round});
      assert.deepEqual(revealView(reveal).boards.map(b => b.score), [null, null, null, null]);
      for (let board = 0; board < 4; board++) {
        const old = reveal;
        reveal = nextReveal(reveal);
        assert.equal(old.revealed, board);
        const view = revealView(reveal), shown = view.boards[board];
        assert.equal(shown.number, board + 1);
        assert.equal(shown.player, (us ? report.boards[board].a : report.boards[board].b).name);
        assert.equal(shown.white, us ? report.boards[board].white : !report.boards[board].white);
        assert.equal(shown.score, us ? report.boards[board].score : 1 - report.boards[board].score);
        assert.ok(view.boards.slice(board + 1).every(b => b.score === null));
      }
      assert.equal(revealView(reveal).points, us ? report.points : 4 - report.points);
      assert.ok(revealView(reveal).complete);
      assert.equal(JSON.stringify(completed), original);
      // Saves predate this feature and contain neither a preference nor reveal progress.
      assert.ok(validSave(completed));
      assert.deepEqual(restoreSave(JSON.parse(original)), completed);
    }
  }
});

test('either match orientation gives the visible running score and keeps hidden outcomes private', () => {
  for (const side of ['a', 'b']) {
    let reveal = createMatchReveal(match([1, 0, 0.5, 1], side));
    const expected = [[1, 0], [1, 1], [1.5, 1.5], [2.5, 1.5]];
    for (const [own, other] of expected) {
      reveal = nextReveal(reveal);
      assert.equal(revealView(reveal).points, own);
      assert.equal(revealView(reveal).otherPoints, other);
    }
  }
  const one = nextReveal(createMatchReveal(match([1, 0, 0.5, 1])));
  const two = nextReveal(createMatchReveal(match([1, 1, 1, 0])));
  assert.deepEqual(revealView(one), revealView(two));
});

test('skip works at every board, is idempotent and leaves the computed report unchanged', () => {
  const report = match([0.5, 1, 0, 0.5]), original = structuredClone(report);
  for (let count = 0; count <= 4; count++) {
    const partial = {...createMatchReveal(report), revealed: count};
    const skipped = skipReveal(partial);
    assert.equal(partial.revealed, count);
    assert.equal(skipped.revealed, 4);
    assert.deepEqual(revealView(skipped).boards.map(b => b.score), [0.5, 1, 0, 0.5]);
    assert.deepEqual(skipReveal(skipped), skipped);
    assert.deepEqual(nextReveal(skipped), skipped);
  }
  assert.deepEqual(report, original);
});

test('commentary follows the score, specialist rating upset, last board and actual tiebreak context', () => {
  const line = (scores, count, options = {}) => revealView({...createMatchReveal(match(scores), options), revealed: count}).commentary;
  assert.match(line([1, 0, 0.5, 1], 1), /Your team leads/);
  assert.match(line([1, 0, 0.5, 1], 2), /match is level/);
  assert.match(line([0, 0, 0.5, 1], 1), /Your team trails/);
  assert.match(line([1, 0, 0.5, 1], 3), /Board 4 decides the match points/);
  assert.match(line([1, 0.5, 0.5, 0.5], 3), /draw on board 4 will secure/);
  assert.match(line([0, 0.5, 0.5, 1], 3), /win on board 4 will save/);
  assert.match(line([1, 1, 1, 0], 3), /match win is secured/);
  assert.match(line([0, 0, 0, 1], 3), /opposition has secured/);
  for (const [last, ending] of [[1, /Two match points/], [0.5, /One match point each/], [0, /No match points/]]) {
    const final = line([1, 0, 0.5, last], 4);
    assert.match(final, /last board settles/);
    assert.match(final, ending);
    assert.doesNotMatch(final, /Tiebreaks/);
  }
  assert.match(line([1, 0, 0.5, 0.5], 4, {tiedOnMatchPoints: true}), /Tiebreaks separate the places/);
  assert.doesNotMatch(line([1, 0, 0.5, 0.5], 3, {tiedOnMatchPoints: true}), /Tiebreaks/);
  for (const side of ['a', 'b']) {
    const report = match([1, 0, 0.5, 1], side), own = side, other = side === 'a' ? 'b' : 'a';
    // The game base, rather than today's effective rating or historical source, defines the gap.
    report.boards[0][other].baseRating = 2800;
    assert.match(revealView(nextReveal(createMatchReveal(report))).commentary, /game rating is 100 points higher/);
    report.boards[0][other].baseRating = 2799;
    assert.doesNotMatch(revealView(nextReveal(createMatchReveal(report))).commentary, /points higher/);
    report.boards[1][own].baseRating = 2800;
    assert.match(revealView({...createMatchReveal(report), revealed: 2}).commentary, /game rating 100 points lower/);
  }
});

test('commentary never repeats within any four-board score sequence', () => {
  for (let sequence = 0; sequence < 81; sequence++) {
    let value = sequence;
    const scores = Array.from({length: 4}, () => {const score = value % 3 / 2; value = Math.floor(value / 3); return score;});
    let reveal = createMatchReveal(match(scores));
    const lines = [];
    for (let board = 0; board < 4; board++) {reveal = nextReveal(reveal); lines.push(revealView(reveal).commentary);}
    assert.equal(new Set(lines).size, 4);
  }
});

test('automatic playback pauses, resumes, slows an undecided last board and cancels on skip', () => {
  const fake = clock(), changes = [];
  const playback = playReveal(createMatchReveal(match([1, 0, 0.5, 1])), {
    ...fake, onChange: () => changes.push(playback.state.revealed),
  });
  assert.equal(fake.timers.size, 1);
  assert.equal(fake.tick(), 1800);
  playback.setPaused(true);
  assert.equal(fake.timers.size, 0);
  playback.next();
  assert.equal(playback.state.revealed, 2);
  assert.equal(fake.timers.size, 0);
  playback.setPaused(false);
  fake.tick();
  assert.equal(playback.state.revealed, 3);
  assert.equal([...fake.timers.values()][0].delay, 3200);
  playback.skip();
  assert.equal(playback.state.revealed, 4);
  assert.equal(fake.timers.size, 0);
  assert.deepEqual(revealView(playback.state).boards.map(b => b.score), [1, 0, 0.5, 1]);
  assert.ok(changes.includes(4));
});

test('manual/reduced-motion playback waits for input, and disposal cancels future updates', () => {
  const fake = clock(); let changes = 0;
  const playback = playReveal(createMatchReveal(match([1, 1, 1, 1])), {
    ...fake, automatic: false, onChange: () => changes++,
  });
  assert.equal(playback.paused, true);
  assert.equal(fake.timers.size, 0);
  playback.next();
  assert.equal(playback.state.revealed, 1);
  playback.setPaused(false);
  const stale = [...fake.timers.values()][0].callback;
  playback.dispose();
  assert.equal(fake.timers.size, 0);
  const count = changes;
  stale(); playback.next(); playback.skip(); playback.setPaused(false);
  assert.equal(changes, count);
  assert.equal(playback.state.revealed, 1);
});

test('the public reveal markup escapes names, survives rerender and withholds final report details', () => {
  const previous = {...ui};
  try {
    ui.state = {teamName: '<team>'}; ui.revealOpponent = '<opponent>';
    const report = match([1, 1, 0.5, 0]); report.boards[0].a.name = '<script>player</script>';
    ui.reveal = playReveal(createMatchReveal(report), {automatic: false});
    const initial = matchRevealMarkup();
    assert.ok(initial.includes('&lt;script&gt;player&lt;/script&gt;'));
    assert.ok(initial.includes('&lt;team&gt;')); assert.ok(initial.includes('&lt;opponent&gt;'));
    assert.equal((initial.match(/Pending/g) || []).length, 4);
    assert.ok(!initial.includes('2½ – 1½'));
    ui.reveal.next();
    const partial = matchRevealMarkup();
    assert.equal((partial.match(/Pending/g) || []).length, 3);
    assert.ok(partial.includes('1 of 4 boards revealed'));
    ui.reveal.skip();
    const finished = matchRevealMarkup();
    assert.ok(!finished.includes('Pending'));
    assert.ok(finished.includes('2½ – 1½'));
    assert.ok(finished.includes('4 of 4 boards revealed'));
  } finally {endMatchReveal(); Object.assign(ui, previous);}
});

test('starting a browser reveal respects reduced motion and a tab hidden during simulation', () => {
  const previous = {...ui}, oldDocument = globalThis.document, oldMatchMedia = globalThis.matchMedia;
  let reduced = true;
  globalThis.document = {hidden: false};
  globalThis.matchMedia = () => ({matches: reduced});
  try {
    beginMatchReveal(match([1, 0, 0.5, 1]));
    assert.equal(ui.reveal.paused, true);
    reduced = false;
    beginMatchReveal(match([1, 0, 0.5, 1]));
    assert.equal(ui.reveal.paused, false);
    globalThis.document.hidden = true;
    beginMatchReveal(match([1, 0, 0.5, 1]));
    assert.equal(ui.reveal.paused, true);
  } finally {
    endMatchReveal(); Object.assign(ui, previous);
    globalThis.document = oldDocument; globalThis.matchMedia = oldMatchMedia;
  }
});

test('updates show scores and commentary and move focus from a completed control to the report', () => {
  const previous = {...ui}, oldDocument = globalThis.document;
  const nodes = new Map(), node = selector => {
    if (!nodes.has(selector)) nodes.set(selector, {textContent: '', disabled: false,
      classList: {toggle() {}}, querySelector: suffix => node(`${selector} ${suffix}`),
      focus() {globalThis.document.activeElement = this;}});
    return nodes.get(selector);
  };
  const root = {querySelector: node, contains: element => [...nodes.values()].includes(element)};
  globalThis.document = {querySelector: () => root, activeElement: node('[data-action="reveal-skip"]')};
  try {
    const after = [{id: 'YOU', mp: 2, w: 1}, {id: 'B', mp: 0, w: 0}];
    ui.reveal = playReveal(createMatchReveal(match([1, 0, 0.5, 1]), {after}), {automatic: false});
    const live = node('#reveal-commentary');
    updateMatchReveal();
    assert.equal(node('#reveal-score').textContent, '0 – 0');
    assert.equal(live.querySelector('.reveal-standing').textContent, '');
    ui.reveal.skip(); updateMatchReveal();
    assert.match(live.querySelector('.reveal-message').textContent, /Two match points/);
    assert.doesNotMatch(live.querySelector('.reveal-message').textContent, /standings/);
    assert.match(live.querySelector('.reveal-standing').textContent, /#1 in the standings with 2 match points/);
    assert.match(live.querySelector('.sr-only').textContent, /2½ to 1½/);
    assert.equal(node('[data-action="reveal-next"]').disabled, true);
    assert.equal(node('[data-action="reveal-report"]').disabled, false);
    assert.equal(globalThis.document.activeElement, node('[data-action="reveal-report"]'));
    assert.equal(node('[data-reveal-board="4"] .board-score').textContent, '1 – 0');
  } finally {endMatchReveal(); Object.assign(ui, previous); globalThis.document = oldDocument;}
});

test('forecast upsets and the clinching board stay on the sheet with no spoilers in either orientation', () => {
  for (const side of ['a', 'b']) {
    const report = match([1, 1, 0.5, 0], side);
    report.boards[0].probabilities = side === 'a' ? {win: 0.14, draw: 0.46, loss: 0.4} : {win: 0.4, draw: 0.46, loss: 0.14};
    const initial = createMatchReveal(report);
    assert.ok(revealView(initial).boards.every(b => !b.highlight));
    const one = revealView(nextReveal(initial));
    assert.match(one.commentary, /14%/);
    assert.match(one.boards[0].highlight, /Upset.*14%/);
    assert.ok(one.boards.slice(1).every(b => !b.highlight));
    const end = revealView(skipReveal(initial));
    assert.equal(end.boards[0].highlight, one.boards[0].highlight);
    assert.match(end.boards[2].highlight, /match win/i);
    assert.equal(end.boards[3].highlight, '');
    assert.doesNotMatch(end.commentary, /last board settles/);
  }
});

test('only the completed reveal reports a rise into first place or a title', () => {
  const before = [{id: 'OTHER', mp: 18}, {id: 'YOU', mp: 17, w: 8}, {id: 'B', mp: 16}];
  const after = [{id: 'YOU', mp: 19, w: 9}, {id: 'OTHER', mp: 18}, {id: 'B', mp: 18}];
  const start = createMatchReveal(match([1, 0.5, 0.5, 0.5]), {round: 11, before, after});
  const alternate = createMatchReveal(match([1, 0.5, 0.5, 0]), {round: 11, before, after: before});
  assert.match(revealView(start).commentary, /win guarantees first/i);
  for (let revealed = 0; revealed < 4; revealed++)
    assert.deepEqual(revealView({...start, revealed}), revealView({...alternate, revealed}));
  assert.match(revealView({...start, revealed: 3}).commentary, /draw on board 4 guarantees first place/i);
  const final = revealView(skipReveal(start));
  assert.match(final.commentary, /#2 to #1.*19 match points/);
  assert.match(final.commentary, /champions/i);
  assert.match(final.boards[3].highlight, /match win/i);
});

test('a favourite winning with a large draw chance is not an upset and a loss can clinch for the opponent', () => {
  const report = match([0, 0, 0.5, 1]);
  report.boards[0].probabilities = {win: 0.12, draw: 0.7, loss: 0.18};
  report.boards[1].probabilities = {win: 0.41, draw: 0.4, loss: 0.19};
  const view = revealView(skipReveal(createMatchReveal(report)));
  assert.equal(view.boards[0].highlight, '');
  assert.match(view.boards[1].highlight, /Upset.*19%/);
  assert.match(view.boards[2].highlight, /opposition/i);
  assert.equal(view.boards[3].highlight, '');
});

test('a perfect run needs a match win, including when a draw would guarantee the title', () => {
  const before = [{id: 'YOU', mp: 20, w: 10}, {id: 'OTHER', mp: 19}, {id: 'B', mp: 18}];
  const start = createMatchReveal(match([1, 0, 0.5, 1]), {round: 11, before});
  assert.match(revealView(start).commentary, /draw guarantees first place.*11–0–0/);
  assert.match(revealView({...start, revealed: 3}).commentary, /win on board 4 completes an 11–0–0/);
  const lostChance = createMatchReveal(match([0, 0, 1, 1]), {round: 11, before});
  assert.doesNotMatch(revealView({...lostChance, revealed: 3}).commentary, /11–0–0/);
});

test('the first board to secure either side survives skipping, for every four-board scoreline', () => {
  for (let sequence = 0; sequence < 81; sequence++) {
    const scores = Array.from({length: 4}, (_, index) => Math.floor(sequence / 3 ** index) % 3 / 2);
    const final = scores.reduce((a, b) => a + b, 0);
    const expected = scores[0] + scores[1] + scores[2];
    const early = expected > 2 || expected < 1;
    const view = revealView(skipReveal(createMatchReveal(match(scores, 'b'))));
    const highlights = view.boards.filter(b => b.highlight);
    assert.equal(highlights.length, 1);
    assert.equal(highlights[0].number, early ? 3 : 4);
    assert.match(highlights[0].highlight, final === 2 ? /draw/ : final > 2 ? /match win/ : /opposition/);
  }
});

test('match reports mark the same deciding board as the reveal, in either orientation', async () => {
  const {matchReport} = await import('../dist/app-reports.js');
  const draft = completeDraft(initialState(), random(4242));
  let tournament = startTournament(draft.squad, draft.teamName, 4242, draft.traits, draft.profiles);
  for (let round = 1; round <= 11; round++) {
    tournament = simulateRound(tournament);
    const report = tournament.rounds.at(-1).find(m => m.a === 'YOU' || m.b === 'YOU');
    const view = revealView(skipReveal(createMatchReveal(report, {round})));
    const decided = view.boards.find(b => b.highlight.match(/Secured|Settled/));
    const markup = matchReport(round, {...draft, tournament});
    const rows = markup.split('<div class="board-result">').slice(1);
    assert.equal(rows.length, 4);
    rows.forEach((row, i) => assert.equal(row.includes('board-decider'), decided.number === i + 1, `round ${round} board ${i + 1}`));
    const label = decided.highlight.split(' · ').at(-1);
    assert.ok(rows[decided.number - 1].includes(label));
  }
});
