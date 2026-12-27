// Replay optimisations must not change any output. The reference fixture was
// recorded from the unoptimised engine; the ruleset guard checks the reports.
import test from 'node:test';
import assert from 'node:assert/strict';
import {expectedMatchPoints,boardProbabilities} from '../dist/engine.js';
import {random} from '../dist/engine-random.js';
import {replayRankedRun} from '../dist/ranked-run.js';
import {loadCatalogue,readFixture,replayIdentity,sameIdentity,digest} from '../scripts/ruleset-guard.mjs';
import {readReference,captureReference,clearPlanningCaches,replayStates,detailedEntries,roundObservations} from '../scripts/ranked-replay-reference.mjs';

await loadCatalogue();
const guard=readFixture(),reference=readReference();
const recorded=sameIdentity(reference.identity,replayIdentity());
const skip=recorded?false:'The replay identity changed; rerun node scripts/ranked-replay-reference.mjs --write after the guard is rewritten.';

// The original distribution arithmetic, kept verbatim as the exact reference.
function referenceExpectedMatchPoints(probabilities) {
  let distribution = [1];
  for (const p of probabilities) {
    const next = Array(distribution.length + 2).fill(0);
    distribution.forEach(
      (value,
       i) => [p.loss, p.draw, p.win].forEach((chance, score) => next[i + score] += value * chance));
    distribution = next;
  }
  return distribution[4] + 2 * distribution.slice(5).reduce((sum, value) => sum + value, 0);
}

test('repeated board forecasts preserve exact probabilities and return independent results',()=>{
  for(const difference of [-2000,-1024.25,-1024,-14.5,-0.25,0,12.125,387.75,1024,1024.25,2000]){
    for(const white of [true,false])for(const shift of [0,-0.7,0.1,0.9]){
      const a=2700+difference+(white?-28:28);
      const expected=1/(1+10**(-difference/320));
      const draw=Math.max(0,Math.min(0.5*Math.exp(-Math.abs(difference)/600)+shift,2*Math.min(expected,1-expected)));
      const oracle={win:expected-draw/2,draw,loss:1-expected-draw/2};
      const first=boardProbabilities(a,2700,white,shift);
      assert.deepEqual(first,oracle);
      first.win=-1;
      assert.deepEqual(boardProbabilities(a,2700,white,shift),oracle);
    }
  }
});

test('match-point distributions equal the reference arithmetic bit for bit',()=>{
  const rng=random(0x4d415443);
  const boards=[];
  for(let i=0;i<4000;i++)boards.push(boardProbabilities(2300+rng()*700,2300+rng()*700,rng()<0.5,(rng()-0.5)*0.2));
  boards.push({win:1,draw:0,loss:0},{win:0,draw:1,loss:0},{win:0,draw:0,loss:1},{win:0.5,draw:0,loss:0.5});
  for(let i=0;i+4<=boards.length;i++){
    const sample=boards.slice(i,i+4);
    assert.ok(Object.is(expectedMatchPoints(sample),referenceExpectedMatchPoints(sample)),`boards ${i}`);
  }
  // Other lengths, including those without a fifth slot, and a longer input after a short one.
  for(const length of [0,1,2,3,5,8,2,4]){
    const sample=boards.slice(0,length);
    assert.ok(Object.is(expectedMatchPoints(sample),referenceExpectedMatchPoints(sample)),`${length} boards`);
  }
});

test('every guard transcript replays to the recorded complete game',{skip},()=>{
  clearPlanningCaches();
  guard.current.ranked.forEach((entry,index)=>assert.equal(digest(replayStates(entry).at(-1)),reference.games[index].gameDigest,
    `${entry.difficulty} ${entry.format}`));
});

test('round recommendations, previews and planned lineups match the reference',{skip},()=>{
  clearPlanningCaches();
  detailedEntries(guard).forEach((entry,index)=>assert.deepEqual(roundObservations(entry),reference.rounds[index].rounds,
    `${entry.difficulty} ${entry.format}`));
});

test('planner caches never change a replay',()=>{
  const [first,second]=guard.current.ranked;
  clearPlanningCaches();
  const cold=replayRankedRun(first.ticket,first.actions);
  replayRankedRun(second.ticket,second.actions);
  assert.deepEqual(replayRankedRun(first.ticket,first.actions),cold,'warm caches from another run');
  assert.deepEqual(replayRankedRun(first.ticket,first.actions),cold,'caches warmed by the same run');
});

test('the reference capture is reproducible',{skip:skip||!process.env.FULL_TEST&&'Run with FULL_TEST=1.'},()=>{
  assert.deepEqual(captureReference(guard),reference);
});
