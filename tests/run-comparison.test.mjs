import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../server/sqlite.mjs';
import { readCatalogue } from '../server/catalog.mjs';
import { configureCatalogue, initialState, completeDraft, random, startTournament, simulateRound, rotateReserve, setBoardOrder } from '../dist/engine.js';
import { snapshotRun, validRun, serializeRunHistory, parseRunHistory } from '../dist/run-history.js';
import { summarizeRun, compareRunReports } from '../dist/run-comparison.js';
import { runComparison, runComparisonMarkup } from '../dist/app-run-comparison.js';
import { runHistory, runDetails } from '../dist/app-run-history.js';
import { registerEvents } from '../dist/app-events.js';
import { ui } from '../dist/app-state.js';
import { copy } from '../dist/content.js';

const db = openDatabase(':memory:');
configureCatalogue(await readCatalogue(db));
db.close();
const draft = completeDraft(initialState(), random(831));
function completed(format, difficulty, seed, rotate) {
  let tournament = startTournament(draft.squad, draft.teamName, seed, draft.traits, draft.profiles, format, difficulty);
  for (let round = 0; round < 11; round++) {
    if (rotate) {
      const slot = tournament.squad.indexOf(draft.squad[round % 5]);
      if (slot < 4) tournament = rotateReserve(tournament, slot);
      tournament = setBoardOrder(tournament, tournament.squad.slice(0, 4).reverse());
    }
    tournament = simulateRound(tournament);
  }
  return snapshotRun({ ...draft, phase: 'results', tournament }, '2026-12-12T12:00:00.000Z');
}
const left = completed('swiss', 'normal', 831, false);
const right = completed('round-robin', 'master', 0, true);

test('comparison labels independent difficulty, format, seed, mode, field and rule metadata', () => {
  assert.ok(validRun(left)); assert.ok(validRun(right));
  const changed = { ...right, mode: 'expert', rulesVersion: 'historical-rules', catalogueRelease: 'historical-catalogue' };
  const result = compareRunReports(left, changed);
  assert.deepEqual(result.differences, ['difficulty', 'format', 'seed', 'fieldSize', 'mode', 'rulesVersion', 'catalogueRelease']);
  assert.deepEqual(result.runs.map(run => [run.difficulty, run.format, run.seed, run.fieldSize, run.rank]), [
    ['normal', 'swiss', 831, 50, left.rank], ['master', 'round-robin', 0, 12, right.rank],
  ]);
  assert.deepEqual(result.runs.map(run => run.summary), [left.summary, right.summary]);
});

test('player contributions, exact board positions, reserves and fatigue come from every recorded round', () => {
  for (const archived of [left, right]) {
    const report = summarizeRun(archived);
    assert.equal(report.players.reduce((sum, player) => sum + player.games, 0), 44);
    assert.equal(report.players.reduce((sum, player) => sum + player.rests, 0), 11);
    assert.equal(report.players.reduce((sum, player) => sum + player.points, 0), archived.summary.bp);
    assert.equal(report.rank, archived.rank);
    assert.equal(report.rounds.at(-1).totalMatchPoints, archived.summary.mp);
    for (const [index, round] of archived.rounds.entries()) {
      const us = round.match.a === 'YOU', ours = us ? 'a' : 'b';
      const players = round.match.boards.map(board => board[ours].id);
      assert.deepEqual(report.rounds[index].boards.map(board => board.id), players);
      assert.deepEqual(report.rounds[index].resting, archived.squad.filter(player => !players.includes(player.id)).map(player => player.id));
      assert.equal(report.rounds[index].points, us ? round.match.points : 4 - round.match.points);
      for (const player of report.players) {
        const boardIndex = players.indexOf(player.id), row = player.history[index];
        assert.equal(row.board, boardIndex < 0 ? null : boardIndex + 1);
        if (boardIndex < 0) assert.deepEqual([row.score, row.beforeLoad, row.afterLoad], [null, null, null]);
        else {
          const board = round.match.boards[boardIndex];
          assert.equal(row.score, us ? board.score : 1 - board.score);
          assert.equal(row.beforeLoad, board[ours].fatigueLoad);
          assert.equal(row.afterLoad, board[ours].afterFatigue);
        }
      }
    }
    for (const [index, player] of report.players.entries()) {
      const played = player.history.filter(row => row.board !== null);
      assert.equal(player.games, played.length);
      assert.equal(player.w + player.d + player.l, played.length);
      assert.equal(player.points, player.w + player.d / 2);
      assert.equal(player.peakRecordedLoad, played.length ? Math.max(...played.flatMap(row => [row.beforeLoad, row.afterLoad])) : null);
      assert.equal(player.load, archived.squad[index].load);
      assert.equal(player.finalBoard, index === 4 ? null : index + 1);
    }
  }
  const unused = summarizeRun(left).players.find(player => player.games === 0);
  assert.ok(unused); assert.equal(unused.rests, 11); assert.equal(unused.peakRecordedLoad, null);
  assert.equal(unused.load, 0); // A known final zero does not invent eleven rest snapshots.
  assert.ok(summarizeRun(right).players.every(player => player.games > 0 && player.rests > 0));
});

test('older metadata defaults and missing forecasts remain readable without inventing historical values', () => {
  const legacy = structuredClone(left);
  delete legacy.difficulty; delete legacy.format; delete legacy.ratingRules;
  legacy.rulesVersion = 'retired-rules';
  for (const round of legacy.rounds) for (const board of round.match.boards) delete board.probabilities;
  // Archive validation accepts observed readiness from older rules. Use it directly.
  const side = legacy.rounds[0].match.a === 'YOU' ? 'a' : 'b';
  const observed = legacy.rounds[0].match.boards[0][side];
  observed.fatigueLoad = 77; observed.afterFatigue = 82;
  assert.ok(validRun(legacy));
  const [loaded] = parseRunHistory(serializeRunHistory([legacy]));
  const report = summarizeRun(loaded);
  assert.equal(report.difficulty, 'grandmaster'); assert.equal(report.format, 'swiss'); assert.equal(report.ratingRules, null);
  assert.ok(report.players.filter(player => player.games > 0).every(player => player.expected === null));
  const history = report.players.find(player => player.id === observed.id).history[0];
  assert.deepEqual([history.beforeLoad, history.afterLoad], [77, 82]);
  const markup = runComparisonMarkup([loaded, right], loaded, right);
  assert.ok(markup.includes(copy.runComparison.unavailable));
  assert.ok(markup.includes(copy.runComparison.sourceRatings));
  assert.ok(markup.includes(copy.difficulty.names.grandmaster));
});

test('partial forecasts mark only the affected player total unavailable', () => {
  const partial = structuredClone(right), match = partial.rounds[0].match;
  const playerId = (match.a === 'YOU' ? match.boards[0].a : match.boards[0].b).id;
  delete match.boards[0].probabilities;
  assert.ok(validRun(partial));
  const report = summarizeRun(partial);
  assert.equal(report.players.find(player => player.id === playerId).expected, null);
  assert.ok(report.players.filter(player => player.id !== playerId).every(player => Number.isFinite(player.expected)));
});

test('32-team historical reports compare alongside current 12- and 50-team fields', () => {
  const legacy = structuredClone(left), original = legacy.rounds[0].match;
  const record = { w: 0, d: 11, l: 0, mp: 11, bp: 22, sb: 242 };
  legacy.id = 'legacy-32'; legacy.rank = 1; legacy.summary = { ...record };
  delete legacy.difficulty; delete legacy.format; delete legacy.ratingRules;
  legacy.rulesVersion = 'retired-32-team-rules';
  legacy.standings = Array.from({ length: 32 }, (_, index) => ({ id: index ? `old:${index}` : 'YOU', name: `Old ${index}`, flag: '⚑', seedingRating: 2700, ...record }));
  let order = legacy.standings.map(team => team.id);
  const ownSide = original.a === 'YOU' ? 'a' : 'b', otherSide = ownSide === 'a' ? 'b' : 'a';
  legacy.rounds = Array.from({ length: 11 }, () => {
    const matches = Array.from({ length: 16 }, (_, index) => ({ a: order[index], b: order[31 - index], points: 2 }));
    const fixture = matches.find(match => match.a === 'YOU' || match.b === 'YOU');
    const boards = original.boards.map(board => ({ ...structuredClone(board), score: 0.5,
      a: structuredClone(board[fixture.a === 'YOU' ? ownSide : otherSide]),
      b: structuredClone(board[fixture.a === 'YOU' ? otherSide : ownSide]),
    }));
    for (const board of boards) delete board.probabilities;
    order = [order[0], order.at(-1), ...order.slice(1, -1)];
    return { matches, match: { ...fixture, boards } };
  });
  assert.ok(validRun(legacy));
  for (const current of [left, right]) {
    const result = compareRunReports(legacy, current);
    assert.equal(result.runs[0].fieldSize, 32);
    assert.equal(result.runs[0].rank, legacy.rank);
    assert.equal(result.runs[0].rounds.at(-1).totalMatchPoints, 11);
    assert.ok(result.differences.includes('fieldSize'));
  }
});

test('both fixture orientations produce the same own scores, order and fatigue history', () => {
  const swapped = structuredClone(right);
  for (const round of swapped.rounds) {
    const match = round.match;
    const fixture = round.matches.find(item => item.a === 'YOU' || item.b === 'YOU');
    [match.a, match.b] = [match.b, match.a]; match.points = 4 - match.points;
    Object.assign(fixture, { a: match.a, b: match.b, points: match.points });
    for (const board of match.boards) {
      [board.a, board.b] = [board.b, board.a]; board.score = 1 - board.score;
      if (board.probabilities) [board.probabilities.win, board.probabilities.loss] = [board.probabilities.loss, board.probabilities.win];
    }
  }
  assert.ok(validRun(swapped));
  assert.deepEqual(summarizeRun(swapped), summarizeRun(right));
});

test('comparison leaves frozen archive data untouched and returns independent report values', () => {
  const before = serializeRunHistory([left, right]);
  const freeze = item => { if (item && typeof item === 'object') { Object.values(item).forEach(freeze); Object.freeze(item); } return item; };
  const a = freeze(structuredClone(left)), b = freeze(structuredClone(right));
  const result = compareRunReports(a, b);
  runComparisonMarkup([a, b], a, b);
  result.runs[0].summary.mp = -1;
  result.runs[0].players[0].profile.stamina = -1;
  result.runs[0].players[0].source.url = 'changed';
  result.runs[0].players[0].history[0].beforeLoad = -1;
  assert.equal(serializeRunHistory([a, b]), before);
});

// String-receiving DOM only. This is inspectable markup evidence, not browser QA.
function markupDocument() {
  const nodes = new Map(), listeners = new Map();
  return {
    activeElement: null, listeners,
    addEventListener(name, callback) { listeners.set(name, callback); },
    querySelector(selector) {
      if (!nodes.has(selector)) nodes.set(selector, {
        innerHTML: '', open: false, value: '', scrollTop: 0, focused: false,
        classList: { toggle() {} }, addEventListener() {},
        showModal() { this.open = true; }, focus() { this.focused = true; },
      });
      return nodes.get(selector);
    },
  };
}

test('archive entry, all-difficulty selectors and selection changes are read-only with focus retained', async () => {
  const previousUI = { ...ui }, documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const mediaDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const document = markupDocument();
  Object.defineProperty(globalThis, 'document', { configurable: true, value: document });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { addEventListener() {} } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ addEventListener() {} }) });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('Comparison must not access storage'); } });
  try {
    ui.state = initialState(); ui.bestRuns = [left, right]; ui.recordDifficulty = 'normal';
    const active = JSON.stringify(ui.state), archive = serializeRunHistory(ui.bestRuns);
    runHistory();
    assert.match(document.querySelector('#dialog-content').innerHTML, /data-action="compare-runs">/);
    runDetails(left.id);
    assert.ok(document.querySelector('#dialog-content').innerHTML.includes(`data-action="compare-runs" data-id="${left.id}"`));
    runComparison(left.id);
    const markup = document.querySelector('#dialog-content').innerHTML;
    assert.equal((markup.match(/data-run-comparison/g) ?? []).length, 2);
    for (const id of [left.id, right.id]) assert.equal((markup.match(new RegExp(`value="${id}"`, 'g')) ?? []).length, 2);
    assert.match(markup, new RegExp(`value="${right.id}" selected`));
    assert.ok(markup.includes('Seed 0')); assert.ok(markup.includes(copy.replay.formats['round-robin']));
    registerEvents();
    document.querySelector('#compare-run-0').value = right.id;
    document.querySelector('#compare-run-1').value = left.id;
    await document.listeners.get('change')({ target: { id: 'compare-run-0', matches: () => true } });
    assert.equal(document.querySelector('#compare-run-0').focused, true);
    assert.match(document.querySelector('#dialog-content').innerHTML, new RegExp(`value="${right.id}" selected`));
    assert.equal(JSON.stringify(ui.state), active); assert.equal(serializeRunHistory(ui.bestRuns), archive);
    ui.bestRuns = [left]; runHistory();
    assert.match(document.querySelector('#dialog-content').innerHTML, /data-action="compare-runs" disabled aria-describedby="compare-runs-help"/);
    const unchanged = document.querySelector('#dialog-content').innerHTML;
    runComparison(left.id);
    assert.equal(document.querySelector('#dialog-content').innerHTML, unchanged);
  } finally {
    Object.assign(ui, previousUI);
    for (const [key, descriptor] of [['document', documentDescriptor], ['window', windowDescriptor], ['matchMedia', mediaDescriptor], ['localStorage', storageDescriptor]]) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
    }
  }
});

test('comparison escapes legacy source ratings in either selected run', () => {
  const legacy = structuredClone(left);
  delete legacy.ratingRules;
  legacy.squad[0].rawRating = '<img src=x onerror=alert(1)>';
  assert.ok(validRun(legacy));
  const [loaded] = parseRunHistory(serializeRunHistory([legacy]));
  assert.equal(loaded.squad[0].rawRating, legacy.squad[0].rawRating);
  for (const runs of [[loaded, right], [right, loaded]]) {
    const markup = runComparisonMarkup(runs, ...runs);
    assert.ok(markup.includes('<dd>&lt;img src=x onerror=alert(1)&gt;</dd>'));
    assert.ok(!/<img\b/i.test(markup));
  }
});

test('comparison escapes stored strings and supplies labelled native controls and disclosures', () => {
  const unsafe = structuredClone(left);
  unsafe.teamName = '<img src=x onerror=alert(1)>';
  unsafe.squad[0].name = '<script>bad()</script>';
  unsafe.standings.filter(team => team.id !== 'YOU').forEach(team => { team.name = '<opponent>'; });
  const markup = runComparisonMarkup([unsafe, right], unsafe, right);
  assert.ok(!markup.includes(unsafe.teamName)); assert.ok(!markup.includes(unsafe.squad[0].name)); assert.ok(!markup.includes('<opponent>'));
  assert.ok(markup.includes('&lt;img')); assert.ok(markup.includes('&lt;script&gt;'));
  for (const id of ['compare-run-0', 'compare-run-1']) {
    assert.ok(markup.includes(`<label for="${id}">`)); assert.ok(markup.includes(`<select id="${id}"`));
  }
  assert.equal((markup.match(/<caption>/g) ?? []).length, 10);
  assert.ok(markup.includes('<th scope="col">')); assert.ok(markup.includes('<th scope="row">'));
  assert.equal((markup.match(/<details>/g) ?? []).length, 12);
  assert.equal((markup.match(/data-action="run-round"/g) ?? []).length, 22);
});
