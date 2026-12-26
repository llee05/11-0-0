import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {difficultyMetrics,draftMetrics,compareBalance,comparisonTable,pairedDifficulty,pairedDrafts,pairedRows,ACCEPTANCE} from '../scripts/compare-balance.mjs';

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
test('paired rows compare another tree tournament by tournament on the same seeds',()=>{
  const trial=(cohort,seed,w,mp)=>({format:'swiss',difficulty:'normal',cohort,index:seed,seed,w,d:0,l:11-w,mp,bp:w*3});
  const report=trials=>({pool:100,runs:2,overall:2,offset:0,exceptionalAssignmentsHash:'h',trials});
  const main=report([trial('exceptional',1,11,22),trial('exceptional',2,9,18),trial('overall',1,7,14),trial('overall',2,8,16)]);
  const candidate=report([trial('exceptional',1,10,20),trial('exceptional',2,11,22),trial('overall',1,7,14),trial('overall',2,8,16)]);
  const paired=pairedDifficulty(main,candidate);
  assert.equal(paired.sameExceptionalSquads,true);
  const exceptional=paired.fields.find(f=>f.cohort==='exceptional'),overall=paired.fields.find(f=>f.cohort==='overall');
  assert.deepEqual(exceptional.perfect,{main:1,candidate:1,gained:1,lost:1});assert.equal(exceptional.wins.mean,0.5);
  assert.equal(exceptional.unchanged,0);assert.equal(overall.unchanged,2);assert.equal(overall.wins.mean,0);
  assert.throws(()=>pairedDifficulty({...main,offset:1000},candidate),/same pool/);
  assert.throws(()=>pairedDifficulty({...main,trials:undefined},candidate),/per-tournament trials/);
  const draft=(mp)=>({runs:2,offset:0,fields:[{format:'swiss',difficulty:'normal'}],overall:[{policy:'rating'},{policy:'profile'}],
    drafts:[{squad:[1]},{squad:[2]}],trials:[0,1].map(i=>({draftSeed:i,seed:i,indices:{rating:0,profile:i},results:[{rating:{mp:16},profile:{mp:mp[i]}}]}))});
  const drafts=pairedDrafts(draft([16,17]),draft([17,19]));
  assert.equal(drafts.policies.rating.pairedMP.mean,0);assert.equal(drafts.policies.profile.pairedMP.mean,1.5);
  assert.equal(drafts.policies.profile.sameSquads,2);
  assert.throws(()=>pairedDrafts({...draft([16,17]),offset:256},draft([17,19])),/same runs/);
  const rows=pairedRows(paired,drafts);
  assert.ok(rows.every(row=>row.status==='PAIRED'));assert.equal(rows.length,4);
  assert.match(comparisonTable({rows}),/paired vs main profile draft/);
});
test('the polish-pass baselines record main on disjoint baseline and confirmation seeds under unchanged ranges',()=>{
  const read=name=>JSON.parse(readFileSync(new URL(`../reports/${name}`,import.meta.url)));
  const baseline=read('polish-pass-baseline-2026-12-25.json'),confirmation=read('polish-pass-confirmation-2026-12-25.json');
  for(const file of [baseline,confirmation]){
    assert.deepEqual(file.acceptance,ACCEPTANCE);
    assert.equal(file.difficulty.identity.rules,'career-traits-7/squad-profiles-4/olympiad-9/competitive-draft-2/era-balanced-1');
    assert.equal(file.difficulty.identity.catalogueRelease,'92effab596514e112d7e27b169b0e3b18d99d8aa22d6baca08cc2c78182f97be');
    assert.equal(file.drafts.identity.rules,file.difficulty.identity.rules);
    assert.equal(file.difficulty.fields.length,6);assert.equal(file.drafts.picks,1280);
    const self=compareBalance(file,file.difficulty,file.drafts);
    assert.ok(self.rows.filter(row=>row.check.startsWith('ordinary')).every(row=>row.delta===0&&row.status==='PASS'));
  }
  assert.deepEqual([baseline.difficulty.identity.offset,confirmation.difficulty.identity.offset],[0,20000]);
  assert.deepEqual([baseline.drafts.identity.offset,confirmation.drafts.identity.offset],[0,4096]);
  // Main reproduces the PR #28 integration figures on the baseline seeds.
  assert.equal(baseline.difficulty.identity.exceptionalAssignmentsHash,'6f3a6679a48f6fbb5c91a11243cb783eb94f6a429ee7af0634367ff83c9e5db7');
  assert.deepEqual(baseline.difficulty.fields.map(f=>f.exceptional.perfect),[53,13,3,65,12,2]);
  assert.equal(baseline.drafts.policies.profile.lowerRated,67);
  assert.equal(baseline.drafts.identity.assignmentsHash,'f55987f6a1192c460e4090eae67915bd336350e9cc34e17fc8981f296ef366d2');
});
