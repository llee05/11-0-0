import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {difficultyMetrics,draftMetrics,compareBalance,comparisonTable,ACCEPTANCE} from '../scripts/compare-balance.mjs';

const wins=(n,mean)=>{const counts=Array(12).fill(0);counts[Math.floor(mean)]=n/2;counts[Math.ceil(mean)]+=n/2;return counts;};
const difficultyReport=(rate,meanWins)=>({rules:'r',catalogueRelease:'c',opponentPolicy:'p',pool:100,runs:10,overall:10,offset:0,exceptionalAssignmentsHash:'h',
  table:['swiss','round-robin'].flatMap(format=>['normal','master','grandmaster'].map(difficulty=>({format,difficulty,
    exceptional:{n:1000,perfect:rate[difficulty]*1000,rate:rate[difficulty],interval95:[rate[difficulty]-0.01,rate[difficulty]+0.01],wins:wins(1000,9)},
    overall:{n:200,perfect:0,rate:0,interval95:[0,0.02],wins:wins(200,meanWins)}})))});
const draftReport=(lower,gain)=>({rules:'r',release:'c',runs:256,offset:0,assignmentsHash:'a',
  overall:[{policy:'rating',lower:0,differentFromProfile:5,differentSquads:0,pairedMP:{mean:0,interval95:[0,0]}},
    {policy:'profile',lower,differentFromProfile:0,differentSquads:30,pairedMP:{mean:gain,interval95:[gain-0.04,gain+0.04]}}],
  table:['swiss','round-robin'].flatMap(format=>['normal','master','grandmaster'].flatMap(difficulty=>['rating','profile'].map(policy=>({format,difficulty,policy,
    mp:17,titles:100,titleRate:0.4,place:2,pairedMP:{mean:policy==='rating'?0:gain,interval95:[gain-0.1,gain+0.1]}}))))});
const rates={normal:0.06,master:0.02,grandmaster:0.003};

test('the recorded baseline uses the shared acceptance ranges and reproduces its own difficulty rows',()=>{
  const baseline=JSON.parse(readFileSync(new URL('../reports/release-pass-baseline-2026-12-24.json',import.meta.url)));
  assert.deepEqual(baseline.acceptance,ACCEPTANCE);
  assert.equal(baseline.difficulty.fields.length,6);
  const result=compareBalance(baseline,baseline.difficulty,baseline.drafts);
  assert.ok(result.rows.filter(row=>row.check.startsWith('exceptional')||row.check.startsWith('ordinary')).every(row=>row.status==='PASS'));
  assert.ok(result.rows.filter(row=>row.check.startsWith('ordinary')).every(row=>row.delta===0));
});
test('difficulty rows pass inside the bands, warn on overlapping intervals and fail far outside',()=>{
  const baseline={difficulty:difficultyMetrics(difficultyReport(rates,7.5))};
  const same=compareBalance(baseline,difficultyMetrics(difficultyReport(rates,7.5)),null);
  assert.equal(same.fail,false);assert.equal(same.warn,false);
  const edge=compareBalance(baseline,difficultyMetrics(difficultyReport({...rates,normal:0.045},7.9)),null);
  assert.equal(edge.fail,false);assert.ok(edge.rows.filter(row=>row.status==='WARN').length>=2);
  const harder=compareBalance(baseline,difficultyMetrics(difficultyReport({...rates,master:0.06},6.5)),null);
  assert.equal(harder.fail,true);
  assert.ok(harder.rows.some(row=>row.check.includes('mean wins')&&row.status==='FAIL'));
});
test('draft-depth rows require lower-rated picks and a paired gain without making rating irrelevant',()=>{
  const baseline={difficulty:difficultyMetrics(difficultyReport(rates,7.5)),drafts:draftMetrics(draftReport(26,-0.018))};
  const before=compareBalance(baseline,baseline.difficulty,baseline.drafts);
  assert.equal(before.rows.find(row=>row.check.startsWith('profile picks')).status,'FAIL');
  const deeper=compareBalance(baseline,baseline.difficulty,draftMetrics(draftReport(160,0.12)));
  assert.equal(deeper.fail,false,comparisonTable(deeper));
  const chaotic=compareBalance(baseline,baseline.difficulty,draftMetrics(draftReport(800,0.9)));
  assert.ok(chaotic.rows.some(row=>row.status==='FAIL'));assert.ok(chaotic.rows.some(row=>row.check.startsWith('rating still')&&row.status==='WARN'));
  assert.match(comparisonTable(deeper),/^\| Check \| Value/);
});
