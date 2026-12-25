import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import {configureCatalogue, quickSim, initialState} from '../dist/engine.js';
import {snapshotRun, validRun, serializeRunHistory, parseRunHistory} from '../dist/run-history.js';
import {resultCard, resultCardSvg, resultCardText, notableLine, textWidth, RESULT_CARD_VERSION} from '../dist/result-card.js';
import {tournamentStory} from '../dist/tournament-story.js';
import {ui} from '../dist/app-state.js';
import {resultCardDialog} from '../dist/app-result-card.js';
import {syntheticRun, opponents} from './synthetic-run.mjs';

const db = openDatabase(':memory:');
configureCatalogue(await readCatalogue(db));
db.close();
const game = quickSim({...initialState(), teamName: 'Card <XI> & "Co"'}, 793);
const run = snapshotRun(game, '2026-12-24T10:00:00.000Z');
const sweep = [1, 1, 1, 1], win = [1, 1, 0.5, 0];
const roundsOf = list => list.map((round, i) => ({opponent: opponents(i), ...round}));

test('a card copies the recorded result, squad totals and replay identity without changing the report', () => {
  const before = structuredClone(run), card = resultCard(run);
  assert.deepEqual(run, before);
  assert.ok(validRun(run));
  assert.equal(card.version, RESULT_CARD_VERSION);
  assert.equal(card.teamName, run.teamName);
  assert.equal(card.fieldSize, run.standings.length);
  assert.equal(card.rank, run.rank);
  assert.deepEqual(card.summary, run.summary);
  assert.equal(card.champion, run.rank === 1);
  assert.equal(card.perfect, run.rank === 1 && run.summary.w === 11);
  assert.deepEqual(card.identity, {rulesVersion: run.rulesVersion, catalogueRelease: run.catalogueRelease, seed: run.seed});
  assert.deepEqual(card.squad.map(p => p.id), run.squad.map(p => p.id));
  assert.equal(card.squad.reduce((sum, p) => sum + p.score, 0), run.summary.bp);
  assert.equal(card.squad.reduce((sum, p) => sum + p.games, 0), 44);
  for (const [i, p] of card.squad.entries()) {
    assert.equal(p.rating, run.squad[i].rating);
    assert.equal(p.rawRating, run.squad[i].rawRating);
    assert.equal(p.traitName, run.squad[i].trait ? run.squad[i].traitInfo.name : null);
  }
  const story = tournamentStory(run);
  assert.deepEqual(card.notable[0], {kind: 'top-scorer', round: null, board: null, playerId: story.players[0].id,
    opponent: null, result: story.players[0].points, games: story.players[0].games});
  assert.ok(card.notable.every(entry => ['decisive', 'upset', 'top-scorer', 'clincher'].includes(entry.kind)));
  assert.ok(card.notable.every(entry => card.squad.some(p => p.id === entry.playerId)));
});

test('the same report renders the same card after storage, regardless of when it was recorded', () => {
  const later = snapshotRun(game, '2027-01-01T00:00:00.000Z');
  const stored = parseRunHistory(serializeRunHistory([run])).find(r => r.id === run.id);
  const svg = resultCardSvg(resultCard(run));
  assert.equal(resultCardSvg(resultCard(later)), svg);
  assert.equal(resultCardSvg(resultCard(stored)), svg);
  assert.equal(resultCardText(resultCard(stored), 'https://chess.test/'), resultCardText(resultCard(run), 'https://chess.test/'));
  assert.doesNotMatch(svg, /2026-12-24|2027/);
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 1080 1350"/);
});

test('names are escaped in the card and kept intact in its text', () => {
  const hostile = structuredClone(run);
  hostile.squad[0].name = '<script>alert(1)</script>';
  for (const round of hostile.rounds) for (const board of round.match.boards)
    for (const side of [board.a, board.b]) if (side.id === hostile.squad[0].id) side.name = hostile.squad[0].name;
  const card = resultCard(hostile), svg = resultCardSvg(card);
  assert.doesNotMatch(svg, /<script|Card <XI>/);
  assert.match(svg, /Card &lt;XI&gt; &amp; &quot;Co&quot;/);
  assert.match(svg, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.equal(svg.match(/<text/g).length, svg.match(/<\/text>/g).length);
  assert.match(resultCardText(card), /^11–0–0 · Fantasy Chess Olympiad\nCard <XI> & "Co": /);
  assert.match(resultCardText(card, 'https://chess.test/repo/'), /\nPlay 11–0–0: https:\/\/chess\.test\/repo\/$/);
});

test('a perfect run names its clincher and title margin; a lower finish has neither', () => {
  const perfect = resultCard(syntheticRun(roundsOf([...Array(10).fill({scores: sweep}), {scores: win}]), {teamName: 'Sweep'}));
  assert.equal(perfect.perfect, true);
  assert.equal(perfect.champion, true);
  assert.equal(perfect.titleMargin.margin > 0, true);
  const clincher = perfect.notable.find(entry => entry.kind === 'clincher');
  assert.equal(notableLine(perfect, clincher), `Clincher: round 11, board 3, P3 drew with ${opponents(10)} board 3 to complete 11–0–0`);
  // The clinching round is not repeated as the decisive highlight.
  assert.ok(!perfect.notable.some(entry => entry.kind === 'decisive'));
  const svg = resultCardSvg(perfect);
  assert.match(svg, /PERFECT OLYMPIAD · 11–0–0/);
  assert.match(svg, /11–0–0<\/text>/);

  const lost = syntheticRun(roundsOf([{scores: [0, 0, 0, 0]}, {scores: [0, 0.5, 1, 0]}, {scores: win},
    ...Array(8).fill({scores: [0, 0, 0.5, 0.5]})]));
  const card = resultCard(lost);
  assert.equal(card.champion, false);
  assert.equal(card.titleMargin, null);
  assert.ok(!card.notable.some(entry => entry.kind === 'clincher'));
  assert.deepEqual(card.notable.filter(entry => entry.kind === 'decisive').map(e => [e.round, e.board, e.match]), [[3, 3, 'win']]);
  assert.match(resultCardSvg(card), /FINAL STANDINGS/);
});

test('reports without forecasts give no upset; long names are compressed to their box', () => {
  const legacy = structuredClone(run);
  for (const round of legacy.rounds) for (const board of round.match.boards) delete board.probabilities;
  const card = resultCard(legacy);
  assert.ok(!card.notable.some(entry => entry.kind === 'upset'));
  assert.ok(resultCardSvg(card).length > 0);
  const long = resultCard({...run, teamName: 'W'.repeat(30)});
  assert.match(resultCardSvg(long), /textLength="880" lengthAdjust="spacingAndGlyphs"[^>]*>W{30}</);
  assert.ok(textWidth('iiii', 10) < textWidth('MMMM', 10));
  assert.doesNotMatch(resultCardSvg(resultCard(run)).split('<title')[1].split('</title>')[0], /textLength/);
});

test('the dialog previews the card offline-ready, with download and copy controls but no upload', () => {
  const nodes = new Map(), previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const document = {activeElement: {dataset: {}}, querySelector(selector) {
    if (!nodes.has(selector)) nodes.set(selector, {innerHTML: '', open: false, scrollTop: 0, classList: {toggle() {}}, focus() {}, showModal() {this.open = true;}});
    return nodes.get(selector);
  }};
  Object.defineProperty(globalThis, 'document', {value: document, configurable: true});
  const previous = ui.bestRuns;
  try {
    ui.bestRuns = [run];
    resultCardDialog(run.id);
    const markup = document.querySelector('#dialog-content').innerHTML;
    assert.ok(markup.includes(resultCardSvg(resultCard(run))));
    assert.match(markup, /data-action="card-download"/);
    assert.match(markup, /data-action="card-copy"/);
    assert.match(markup, new RegExp(`data-action="run-details" data-id="${run.id}"`));
    assert.match(markup, /role="status"/);
    assert.doesNotMatch(markup, /https?:\/\/(?!www\.w3\.org)/);
  } finally {
    ui.bestRuns = previous;
    if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
    else delete globalThis.document;
  }
});
