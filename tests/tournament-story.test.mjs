import {victoryMarkup} from '../dist/app-reports.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import {configureCatalogue,quickSim,initialState} from '../dist/engine.js';
import {snapshotRun} from '../dist/run-history.js';
import {tournamentStory, finalRoundStakes, finalRoundTarget, titleDetails} from '../dist/tournament-story.js';
const db=openDatabase(':memory:');configureCatalogue(await readCatalogue(db));db.close();
const run=snapshotRun(quickSim(initialState(),793));
test('the story reconstructs ranks and player totals without changing the archived report',()=>{
  const before=structuredClone(run),story=tournamentStory(run);
  assert.deepEqual(run,before);assert.equal(story.ranks.length,11);
  assert.equal(story.ranks.at(-1).rank,run.rank);assert.equal(story.ranks.at(-1).mp,run.summary.mp);
  assert.equal(story.players.length,5);assert.equal(story.players.reduce((sum,p)=>sum+p.games,0),44);
  assert.equal(story.players.reduce((sum,p)=>sum+p.points,0),run.summary.bp);
  for(const p of story.players){assert.equal(p.w+p.d+p.l,p.games);assert.equal(p.points,p.w+p.d/2);assert.ok(p.expected>=0&&p.expected<=p.games);}
  const scores=run.rounds.map(r=>r.match.a==='YOU'?r.match.points:4-r.match.points);
  assert.equal(Math.abs(story.closest.points-2),Math.min(...scores.map(s=>Math.abs(s-2))));
  if(story.upset){assert.ok(story.upset.win<0.5);const m=run.rounds[story.upset.round-1].match,b=m.boards[story.upset.board-1];assert.equal(m.a==='YOU'?b.score:1-b.score,1);}
});
test('missing historical probabilities produce no invented expectation or upset',()=>{
  const legacy=structuredClone(run);for(const r of legacy.rounds)for(const b of r.match.boards)delete b.probabilities;
  const story=tournamentStory(legacy);assert.equal(story.upset,null);assert.ok(story.players.every(p=>p.expected===null||p.games===0));
});

test('final round guarantees account for the head-to-head opponent and every other contender', () => {
  const stakes = (us, opponent, rival) => finalRoundStakes(finalRoundTarget([{id: 'YOU', mp: us, w: us === 20 ? 10 : 8},
    {id: 'A', mp: opponent}, {id: 'B', mp: rival}].sort((a, b) => b.mp - a.mp), 'A'));
  assert.match(stakes(17, 18, 16), /win guarantees first/i);
  // Another team on 17 can also reach 19. Tiebreaks might apply.
  assert.match(stakes(17, 18, 17), /19 match points.*tiebreaks/i);
  assert.match(stakes(18, 17, 16), /draw guarantees first/i);
  assert.match(stakes(20, 16, 17), /first place is secure.*11–0–0/i);
  assert.match(stakes(16, 17, 19), /3 match points behind/i);
  assert.doesNotMatch(stakes(18, 18, 17), /11–0–0/);
});

test('victory records the actual margin or first separating tiebreak, with no false perfect run', () => {
  const us = {id: 'YOU', mp: 22, sb: 325, bp: 32, seedingRating: 2800, w: 11};
  const rival = {...us, id: 'A', name: '<rival>', mp: 19};
  assert.equal(titleDetails([rival, us]), null);
  assert.equal(titleDetails([us, rival]).perfect, true);
  assert.equal(titleDetails([us, rival]).margin, 3);
  const winner = {...us, mp: 19, w: 9};
  for (const breaker of ['sb', 'bp', 'seedingRating']) {
    const details = titleDetails([winner, {...rival, [breaker]: winner[breaker] - 1}]);
    assert.equal(details.perfect, false);
    assert.equal(details.breaker, breaker);
    assert.equal(details.runnerUp, '<rival>');
  }
  assert.equal(titleDetails([winner, rival]).breaker, 'id');
});

test('perfect and tiebreak finishes use recorded names, scores and boards even when viewing another game', () => {
  const winner = {id: 'YOU', w: 11, mp: 22, sb: 294.5};
  const second = {id: 'A', name: '<runner-up>', mp: 19, sb: 288};
  const boards = [0.5, 0.5, 0, 0.5].map((score, i) => ({score, a: {name: 'Other'}, b: {name: '<player' + i + '>'}}));
  const match = {a: 'A', b: 'YOU', boards};
  const original = structuredClone(match);
  const perfect = victoryMarkup([winner, second], match);
  assert.match(perfect, /PERFECT OLYMPIAD · 11–0–0/);
  assert.match(perfect, /&lt;player3&gt; drew on board 4/);
  assert.match(perfect, /3 match points clear of &lt;runner-up&gt;/);
  const tied = victoryMarkup([{...winner, w: 9, mp: 19}, second], match, true);
  assert.match(tied, /OLYMPIAD CHAMPIONS/);
  assert.match(tied, /Sonneborn–Berger \(294½ to 288\)/);
  assert.doesNotMatch(tied, /11–0–0|eleventh match win/);
  assert.equal(victoryMarkup([second, winner], match), '');
  assert.deepEqual(match, original);
});
