import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import {configureCatalogue,initialState,dailyState,drawOffer,selectPlayer,completeDraft,quickSim,random,validSave,restoreSave,standings,pairTeams,startTournament,simulateRound} from '../dist/engine.js';
import {dailyDate,dailySeed,validDailyDate} from '../dist/daily-challenge.js';
import {roundRobinPairs} from '../dist/tournament-formats.js';
import {snapshotRun,validRun} from '../dist/run-history.js';
const db=openDatabase(':memory:');configureCatalogue(await readCatalogue(db));db.close();

test('daily dates use UTC and reject impossible dates; seeds are fixed and date-specific',()=>{
  assert.equal(dailyDate(new Date('2026-12-12T00:30:00+10:00')),'2026-12-11');
  assert.equal(dailySeed('2026-12-11'),17724380);
  assert.notEqual(dailySeed('2026-12-11'),dailySeed('2026-12-12'));
  for(const date of ['2026-02-30','2026-2-01','invalid',null])assert.equal(validDailyDate(date),false);
});
test('daily manual offers, reload and Quick Draft share numbered streams and retain assignments',()=>{
  const draft=dailyState('2026-12-11'), before=structuredClone(draft);
  let a=drawOffer(draft),b=drawOffer(restoreSave(JSON.parse(JSON.stringify(draft))));
  assert.deepEqual(a,b);assert.deepEqual(draft,before);assert.ok(validSave(a));
  const divergent=selectPlayer(b,b.offer.players[1],0);
  const picked=a.offer.players[0];
  a=selectPlayer(a,picked,0);b=selectPlayer(b,picked,0);
  assert.deepEqual(drawOffer(a),drawOffer(b));
  assert.deepEqual(drawOffer(a).offer,drawOffer(divergent).offer);
  const completed=completeDraft(a,()=>0.01),again=completeDraft(b,()=>0.99);
  assert.deepEqual(completed,again);assert.deepEqual(completed.profiles[picked],a.profiles[picked]);
  const one=quickSim(completed,1),two=quickSim(again,999);
  assert.deepEqual(one,two);assert.equal(one.tournament.seed,dailySeed('2026-12-11','normal'));
  assert.ok(validSave(one));assert.ok(validRun(snapshotRun(one)));
  for(const mutate of [s=>s.challenge.seed++,s=>s.challenge.roll=8,s=>s.challenge.roll=0,s=>s.challenge.date='2026-02-30',s=>s.tournament.seed++]){
    const corrupt=structuredClone(one);mutate(corrupt);assert.equal(validSave(corrupt),false);
  }
});
test('circle schedule plays every opponent exactly once, with no byes, regardless of scores',()=>{
  const ids=Array.from({length:12},(_,i)=>String(i)),pairs=[];
  assert.deepEqual(roundRobinPairs(['A','B','C','D'],0),[['A','D'],['B','C']]);
  assert.deepEqual(roundRobinPairs(['A','B','C','D'],1),[['A','C'],['D','B']]);
  for(let round=0;round<11;round++){
    const fixtures=roundRobinPairs(ids,round);
    assert.equal(new Set(fixtures.flat()).size,12);pairs.push(...fixtures.map(p=>p.sort().join('|')));
  }
  assert.equal(new Set(pairs).size,66);
});
test('round robin uses shared board rules, standings, saves and independent reports',()=>{
  const draft={...completeDraft(initialState(),random(731)),format:'round-robin'};
  let t=startTournament(draft.squad,draft.teamName,731,draft.traits,draft.profiles,draft.format);
  assert.equal(t.teams.length,12);
  const schedule=pairTeams(t);t.teams[0].mp=100;
  assert.deepEqual(pairTeams(t),schedule);t.teams[0].mp=0;
  while(t.round<11){
    assert.ok(validSave({...draft,phase:'tournament',tournament:t}));
    t=simulateRound(t);
  }
  const game={...draft,phase:'results',tournament:t};
  assert.ok(validSave(game));assert.ok(validRun(snapshotRun(game)));
  const rows=standings(t);
  assert.equal(rows.reduce((n,r)=>n+r.mp,0),132);
  assert.equal(rows.reduce((n,r)=>n+r.bp,0),264);
  for(let i=1;i<rows.length;i++)assert.ok(rows[i-1].mp>=rows[i].mp);
  assert.ok(t.teams.every(team=>new Set(team.history.map(h=>h.opponent)).size===11));
  const corrupt=structuredClone(game);corrupt.tournament.format='swiss';assert.equal(validSave(corrupt),false);
});
test('version-four games without new fields restore without migration or mutation',()=>{
  const draft=initialState(),raw=JSON.stringify(draft);
  assert.strictEqual(restoreSave(draft),draft);assert.equal(JSON.stringify(draft),raw);
  assert.equal(Object.hasOwn(draft,'format'),false);assert.equal(Object.hasOwn(draft,'challenge'),false);
  const completed=quickSim(draft,732),copy=structuredClone(completed);
  assert.strictEqual(restoreSave(completed),completed);assert.deepEqual(completed,copy);
  assert.equal(completed.tournament.teams.length,50);assert.ok(validRun(snapshotRun(completed)));
});
