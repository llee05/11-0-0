import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import * as g from '../dist/engine.js';
import {tournamentOpponents} from '../dist/engine-catalogue.js';
import {DIFFICULTIES,OPPONENT_POLICY,PREVIOUS_OPPONENT_POLICY} from '../dist/tournament-difficulties.js';
import {dailySeed} from '../dist/daily-challenge.js';
import {snapshotRun,validRun,keepBestRuns,parseRunHistory,serializeRunHistory} from '../dist/run-history.js';
import {careerRecord,emptyCareer,addCareerRecord,careerStats,parseCareer,writeCareer,readCareer,LEGACY_CAREER_KEY,CAREER_KEY} from '../dist/career.js';
import {parseBackup,serializeBackup} from '../dist/portable-save.js';
import {wilson} from '../scripts/audit-difficulties.mjs';
const db=openDatabase(':memory:');const catalogue=await readCatalogue(db);db.close();g.configureCatalogue(catalogue);
const draft=g.completeDraft(g.initialState(),g.random(741));

test('every difficulty selects a deterministic complete field independently of the draft cutoff',()=>{
  const low=catalogue.opponentPool.nations.find(n=>n.id==='USA-2004');
  assert.ok(low);assert.ok(!g.NATIONS.some(n=>n.id===low.id));
  assert.equal(g.canDraft(g.playerById(low.players[0]),[]),false);
  assert.deepEqual(low.players.map(id=>g.playerById(id).rawRating),[2652,2623,2623,2621,2616]);
  for(const count of [11,49])for(const difficulty of DIFFICULTIES){
    const a=tournamentOpponents(difficulty,count,736),b=tournamentOpponents(difficulty,count,736);
    assert.deepEqual(a,b);assert.equal(a.length,count);assert.equal(new Set(a.map(t=>t.id)).size,count);
    const players=a.flatMap(t=>t.players.map(g.playerById));
    assert.equal(new Set(players.map(p=>p.personId)).size,count*5);
    assert.ok(players.every(p=>p.offerKind!=='legends'&&p.federation));
    if(difficulty!=='grandmaster')for(const t of a){
      assert.equal(new Set(t.players.map(id=>g.playerById(id).nation)).size,1);
      assert.equal(new Set(t.players.map(id=>g.playerById(id).year)).size,1);
    }
  }
  assert.notDeepEqual(tournamentOpponents('normal',49,736),tournamentOpponents('normal',49,737));
  for(const d of ['normal','master','grandmaster'])assert.ok(tournamentOpponents(d,49,736).some(t=>t.players.some(id=>!g.PLAYERS.some(p=>p.id===id))));
});

test('Master registers strongest non-overlapping source top fives, Grandmaster uses stronger all-time editions',()=>{
  const master=tournamentOpponents('master',49,4),gm=tournamentOpponents('grandmaster',49,4);
  assert.equal(master[0].id,'historical:URS-1950');assert.equal(master[0].players.reduce((s,id)=>s+g.playerById(id).rating,0)-g.playerById(master[0].players[4]).rating,11221);
  assert.equal(gm[0].id,'alltime:URS:A');
  const mean=teams=>teams.reduce((sum,t)=>sum+t.players.slice(0,4).reduce((s,id)=>s+g.playerById(id).rating,0)/4,0)/teams.length;
  for(const count of [11,49]){
    const m=mean(tournamentOpponents('master',count,4)),h=mean(gm.slice(0,count));
    assert.ok(h>m);
    const normals=Array.from({length:20},(_,seed)=>mean(tournamentOpponents('normal',count,seed)));
    assert.ok(normals.reduce((s,n)=>s+n,0)/20<m);
  }
});

for(const format of ['swiss','round-robin'])for(const difficulty of DIFFICULTIES)test(`${format} ${difficulty} completes, saves and preserves the registered field`,()=>{
  const initial={...draft,format,difficulty},before=structuredClone(initial),result=g.quickSim(initial,724);
  assert.deepEqual(initial,before);assert.ok(g.validSave(result));assert.ok(validRun(snapshotRun(result)));
  assert.equal(result.tournament.teams.length,format==='swiss'?50:12);
  assert.equal(result.tournament.difficulty,difficulty);assert.equal(result.tournament.opponentPolicy,OPPONENT_POLICY);
  assert.deepEqual(result.tournament.teams.slice(1).map(t=>t.id),tournamentOpponents(difficulty,format==='swiss'?49:11,724).map(t=>t.id));
  const forged=structuredClone(result);forged.difficulty=difficulty==='normal'?'master':'normal';assert.equal(g.validSave(forged),false);
});

test('daily challenges are reproducible per date and difficulty and retain the original Grandmaster stream',()=>{
  const seeds=DIFFICULTIES.map(d=>dailySeed('2026-12-11',d));assert.equal(new Set(seeds).size,3);assert.equal(seeds[2],17724380);
  for(const difficulty of DIFFICULTIES){
    const a=g.dailyState('2026-12-11',difficulty),b=g.restoreSave(JSON.parse(JSON.stringify(a)));
    assert.deepEqual(g.drawOffer(a).offer,g.drawOffer(b).offer);assert.equal(a.challenge.seed,dailySeed(a.challenge.date,difficulty));
    const wrong=structuredClone(a);wrong.challenge.difficulty=difficulty==='normal'?'master':'normal';assert.equal(g.validSave(wrong),false);
  }
});

test('legacy saves resume the exact original field and archived completion identity',()=>{
  const oldCatalogue={...catalogue,opponents:catalogue.legacyOpponents};
  let legacy;
  try {
    g.configureCatalogue(oldCatalogue);
    const state={...draft,difficulty:'grandmaster'};
    legacy=g.quickSim(state,942);
    delete legacy.difficulty;delete legacy.tournament.difficulty;delete legacy.tournament.opponentPolicy;
    legacy.catalogueRelease=catalogue.metadata.compatibleReleases[0];
  }finally{g.configureCatalogue(catalogue);}
  const before=structuredClone(legacy),archived=snapshotRun(legacy),restored=g.restoreSave(legacy);
  assert.ok(restored);assert.ok(g.validSave(restored));assert.deepEqual(legacy,before);
  assert.equal(restored.difficulty,'grandmaster');assert.deepEqual(restored.tournament.teams,legacy.tournament.teams);
  assert.equal(snapshotRun(restored).id,archived.id);
  assert.ok(validRun(archived));const oldReport={...archived};delete oldReport.difficulty;
  assert.ok(validRun(oldReport));assert.equal(careerRecord(oldReport).difficulty,'grandmaster');
  assert.equal(parseBackup(serializeBackup(restored,[oldReport])).game.difficulty,'grandmaster');
  const unknown={...legacy,catalogueRelease:'unknown'};assert.equal(g.restoreSave(unknown),null);
});

test('records retain three runs per difficulty; career totals and achievements filter independently',()=>{
  const sample=snapshotRun(g.quickSim({...draft,format:'round-robin'},824));let runs=[],career=emptyCareer();
  for(const difficulty of DIFFICULTIES)for(let i=0;i<4;i++){
    const run={...sample,id:`${difficulty}-${i}`,difficulty};
    runs=keepBestRuns(runs,run);career=addCareerRecord(career,careerRecord(run));
  }
  assert.equal(runs.length,9);assert.equal(parseRunHistory(serializeRunHistory(runs)).length,9);
  for(const d of DIFFICULTIES){assert.equal(runs.filter(r=>r.difficulty===d).length,3);assert.equal(careerStats(career,d).played,4);}
  assert.equal(careerStats(career).played,12);
  const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  const legacyRecord=careerRecord(sample);delete legacyRecord.difficulty;
  const raw=JSON.stringify({version:1,records:[legacyRecord]});storage.setItem(LEGACY_CAREER_KEY,raw);
  const migrated=writeCareer(storage,[]);assert.equal(migrated.records[0].difficulty,'grandmaster');assert.equal(storage.getItem(LEGACY_CAREER_KEY),raw);
  assert.ok(storage.getItem(CAREER_KEY));assert.deepEqual(readCareer(storage),migrated);
});

test('the Wilson interval reports sample uncertainty, including zero perfect runs',()=>{
  const [low,high]=wilson(0,1000);assert.ok(Math.abs(low)<1e-15);assert.ok(high>0.0038&&high<0.0039);
  const [a,b]=wilson(50,1000);assert.ok(a<0.05&&b>0.05);
});


test('unknown and null difficulties cannot enter saved games or tournament starts',()=>{
  for(const difficulty of ['unknown',null]){
    assert.throws(()=>g.startTournament(draft.squad,draft.teamName,1,draft.traits,draft.profiles,'swiss',difficulty));
    assert.equal(g.validSave({...draft,difficulty}),false);
  }
});

test('legacy active tournaments resume without changing the remaining simulation',()=>{
  let state,t;
  try {
    g.configureCatalogue({...catalogue,opponents:catalogue.legacyOpponents});
    state={...draft,difficulty:'grandmaster'};
    t=g.startTournament(draft.squad,draft.teamName,581,draft.traits,draft.profiles,'swiss','grandmaster');
    for(let i=0;i<3;i++)t=g.simulateRound(g.applyRecommendedLineup(t));
  }finally{g.configureCatalogue(catalogue);}
  delete t.difficulty;delete t.opponentPolicy;
  state={...state,phase:'tournament',tournament:t,catalogueRelease:catalogue.metadata.compatibleReleases[0]};delete state.difficulty;
  const restored=g.restoreSave(state);assert.ok(restored);assert.equal(restored.tournament.opponentPolicy,'legacy-alltime-3');
  assert.deepEqual(g.simulateRound(restored.tournament).rounds.at(-1),g.simulateRound(t).rounds.at(-1));
  const wrong=structuredClone(restored);wrong.tournament.opponentPolicy=OPPONENT_POLICY;assert.equal(g.validSave(wrong),false);
});


test('the opponent pool retains every audited complete source top five and its raw ratings',()=>{
  const periods=['fide-snapshots.json','historical-snapshots.json'].flatMap(name=>JSON.parse(readFileSync(new URL(`../data/${name}`,import.meta.url))).snapshots);
  const expected=new Map(periods.flatMap(period=>period.countries.filter(c=>c.federation!=='FID').map(c=>[`${c.federation}-${period.year}`,c.players.map(p=>p.rawRating)])));
  assert.equal(expected.size,3101);assert.equal(catalogue.opponentPool.nations.length,expected.size);
  for(const nation of catalogue.opponentPool.nations){
    const players=nation.players.map(g.playerById);
    assert.deepEqual(players.map(p=>p.rawRating),expected.get(nation.id),nation.id);
    assert.equal(new Set(players.map(p=>p.personId)).size,5,nation.id);
  }
});


test('one daily result per UTC date and difficulty survives replays and legacy Grandmaster attribution',()=>{
  let career=emptyCareer();
  for(const difficulty of DIFFICULTIES){
    const run=snapshotRun(g.quickSim(g.dailyState('2026-12-11',difficulty)));
    if(difficulty==='grandmaster'){delete run.difficulty;delete run.daily.difficulty;}
    const record=careerRecord(run);career=addCareerRecord(career,record);
    assert.strictEqual(addCareerRecord(career,{...record,id:'replay-'+difficulty}),career);
  }
  assert.equal(career.records.length,3);assert.equal(parseCareer(JSON.stringify(career)).records.length,3);
  for(const difficulty of DIFFICULTIES)assert.equal(careerStats(career,difficulty).played,1);
});


test('migrated drafts preserve offers but new tournaments report the current catalogue',()=>{
  const old=g.drawOffer(g.initialState(),g.random(8));delete old.difficulty;old.catalogueRelease=catalogue.metadata.compatibleReleases[0];
  const restored=g.restoreSave(old);assert.ok(restored);assert.deepEqual(restored.offer,old.offer);
  const completed=g.quickSim(restored,475);assert.equal(completed.difficulty,'grandmaster');assert.ok(g.validSave(completed));
  assert.equal(snapshotRun(completed).catalogueRelease,catalogue.metadata.release);
});


test('registered previous difficulty fields resume with the same next round after selection tuning',()=>{
  const fixture=JSON.parse(readFileSync(new URL('./fixtures/difficulty-policy-1.json',import.meta.url)));
  for(const {game,nextRoundHash} of fixture.rows){
    const before=structuredClone(game),restored=g.restoreSave(game);assert.ok(restored);assert.deepEqual(game,before);
    assert.equal(restored.tournament.opponentPolicy,PREVIOUS_OPPONENT_POLICY);
    assert.deepEqual(restored.tournament.teams,game.tournament.teams);
    const next=g.simulateRound(g.applyRecommendedLineup(restored.tournament));
    const normalized=JSON.parse(JSON.stringify(next.rounds[0],(_key,value)=>typeof value==='number'&&!Number.isInteger(value)?Number(value.toPrecision(12)):value));
    assert.equal(createHash('sha256').update(JSON.stringify(normalized)).digest('hex'),nextRoundHash);
  }
});

test('round robin changes selection only; Swiss and Grandmaster fields retain their previous registration',()=>{
  for(let seed=0;seed<20;seed++)for(const difficulty of DIFFICULTIES){
    const old=tournamentOpponents(difficulty,49,seed,false,PREVIOUS_OPPONENT_POLICY),current=tournamentOpponents(difficulty,49,seed);
    assert.deepEqual(current,old);
    if(difficulty==='grandmaster')assert.deepEqual(tournamentOpponents(difficulty,11,seed,false,PREVIOUS_OPPONENT_POLICY),tournamentOpponents(difficulty,11,seed));
  }
  const early=tournamentOpponents('master',11,1),swiss=tournamentOpponents('master',49,1);
  assert.equal(new Set(early.map(t=>t.code)).size,11);
  const counts=new Map();for(const t of swiss)counts.set(t.code,(counts.get(t.code)??0)+1);
  assert.ok([...counts.values()].every(n=>n<=2));assert.ok([...counts.values()].some(n=>n===2));
});
