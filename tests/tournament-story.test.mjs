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

import {decisiveBoards, clinchingBoard, tournamentReview} from '../dist/tournament-story.js';
import {storyPanel} from '../dist/app-reports.js';
import {syntheticRun, opponents} from './synthetic-run.mjs';
const win = [1, 1, 0.5, 0], sweep = [1, 1, 1, 1];
const roundsOf = (list) => list.map((round, i) => ({opponent: opponents(i), ...round}));

test('decisive boards list only narrow matches and name the board that settled them', () => {
  const run = syntheticRun(roundsOf([
    {scores: win}, {scores: sweep}, {scores: [0, 0.5, 1, 0]},
    {scores: [1, 0, 0.5, 0.5], lineup: [0, 1, 2, 4], players: {4: {streak: 0, traitBonus: 56}}},
    ...Array(7).fill({scores: sweep}),
  ]));
  const decisive = decisiveBoards(run);
  assert.deepEqual(decisive.map(d => [d.round, d.board, d.match, d.score]),
    [[1, 3, 'win', 0.5], [3, 4, 'loss', 0], [4, 4, 'draw', 0.5]]);
  assert.deepEqual(decisive.map(d => d.player), ['P3', 'P4', 'P5']);
  assert.equal(decisive[2].rested, true);
  assert.equal(decisive[2].specialist, true);
  assert.equal(decisive[2].trait, 56);
  assert.ok(decisive.slice(0, 2).every(d => !d.rested && !d.specialist));
});

test('the clinching board needs a title decided in the final round, except in a perfect run', () => {
  const perfect = syntheticRun(roundsOf([...Array(10).fill({scores: sweep}), {scores: win}]));
  assert.equal(perfect.rank, 1);
  assert.deepEqual(clinchingBoard(perfect), {round: 11, board: 3, playerId: 'S:2', player: 'P3',
    opponent: `${opponents(10)} board 3`, score: 0.5, perfect: true});
  // Already 19 points after ten rounds: first place was secure before the last match.
  const secure = syntheticRun(roundsOf([{scores: [1, 0, 0.5, 0.5]}, ...Array(9).fill({scores: sweep}), {scores: win}]));
  assert.equal(secure.rank, 1);
  assert.equal(clinchingBoard(secure), null);
  // Team A wins every other match. Level going in, only the final win secures first.
  const a = {other: 4}, race = syntheticRun(roundsOf([
    {scores: [0, 0.5, 1, 0]}, {scores: sweep, ...a}, {scores: sweep, ...a}, {scores: [1, 0, 0.5, 0.5]},
    {scores: sweep, ...a}, {scores: sweep, ...a}, {scores: sweep}, {scores: sweep, ...a}, {scores: sweep, ...a},
    {scores: sweep}, {scores: win, ...a},
  ]));
  assert.equal(race.rank, 1);
  assert.equal(clinchingBoard(race)?.board, 3);
  assert.equal(clinchingBoard(race).perfect, false);
});

test('the review totals recorded trait, fatigue and rest values without inventing forecasts', () => {
  const rounds = roundsOf(Array.from({length: 11}, (_, i) => ({scores: sweep, lineup: i % 2 ? [0, 1, 2, 4] : [0, 1, 2, 3],
    players: {0: {fatigue: i, traitBonus: i === 2 ? 64 : -8}, 4: {streak: 0}, 3: {streak: i ? 0 : 0}}})));
  const run = syntheticRun(rounds), before = structuredClone(run), review = tournamentReview(run);
  assert.deepEqual(run, before);
  assert.deepEqual(review.specialist, {games: 1, points: 1, elo: 64});
  assert.equal(review.fatigue.games, 10);
  assert.equal(review.fatigue.elo, 55);
  assert.deepEqual(review.fatigue.peak, {playerId: 'S:0', player: 'P1', fatigue: 10, round: 11});
  assert.deepEqual(review.full.map(p => p.player), ['P1', 'P2', 'P3']);
  // Boards 4 alternate between P4 and P5, so every appearance after round one follows a rest.
  assert.deepEqual(review.returns, {games: 10, points: 10});
  assert.equal(review.forecast.points, 44);
  assert.ok(Math.abs(review.forecast.expected - 44 * 0.55) < 1e-9);
  for (const r of run.rounds) for (const b of r.match.boards) delete b.probabilities;
  assert.equal(tournamentReview(run).forecast, null);
});

test('the real report review stays consistent with the story and renders escaped notes', () => {
  const review = tournamentReview(run), story = tournamentStory(run);
  assert.ok(review.decisive.every(d => Math.abs(d.points - 2) <= 0.5));
  assert.ok(Math.abs(review.forecast.expected - story.players.reduce((sum, p) => sum + p.expected, 0)) < 1e-9);
  if (run.rank !== 1) assert.equal(review.clincher, null);
  const hostile = syntheticRun(roundsOf([{scores: win}, ...Array(10).fill({scores: sweep})]),
    {names: ['<b>One</b>', 'Two & Co', 'Three', 'Four', 'Five']});
  hostile.rounds[0].match.boards[2].b.name = '<img src=x>';
  const markup = storyPanel(hostile);
  assert.doesNotMatch(markup, /<img src=x>|<b>One<\/b>/);
  assert.match(markup, /&lt;img src=x&gt;/);
  assert.match(markup, /Decisive boards/);
  assert.match(markup, /Round 1 · Board 3/);
});

test('round links and player scores precede the detailed review in live and archived results', () => {
  for (const archived of [false, true]) {
    const markup = storyPanel(run, archived);
    const rank = markup.indexOf('<ol class="rank-trail">');
    const scores = markup.indexOf('<table class="player-scoreboard">');
    const review = markup.indexOf('<div class="story-review">');
    assert.ok(rank >= 0 && rank < scores && scores < review);
    const rounds = [...markup.slice(rank, scores).matchAll(/data-round="(\d+)"/g)].map(match => Number(match[1]));
    assert.deepEqual(rounds, [1,2,3,4,5,6,7,8,9,10,11]);
  }
});
