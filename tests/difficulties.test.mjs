import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import * as g from '../dist/engine.js';
import {tournamentOpponents} from '../dist/engine-catalogue.js';
import {replayTournament} from '../dist/engine-tournament.js';
import {DIFFICULTIES,OPPONENT_POLICY,PREVIOUS_OPPONENT_POLICY,OPPONENT_POLICIES,validOpponentPolicy} from '../dist/tournament-difficulties.js';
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

test('legacy saves resume the exact original field and archived completion identity',()=>{
  const oldCatalogue={...catalogue,opponents:catalogue.legacyOpponents};
  let legacy;
  try {
    g.configureCatalogue(oldCatalogue);
    // Legacy tournaments were played before the user's colours followed their
    // played board order, so play this one under a policy that projects rating order.
    const state={...draft,difficulty:'grandmaster'};
    let t=g.startTournament(draft.squad,draft.teamName,942,draft.traits,draft.profiles,'swiss','grandmaster','historical-fields-2');
    while(t.round<g.ROUND_COUNT)t=g.simulateRound(g.applyRecommendedLineup(t));
    legacy={...state,phase:'results',tournament:t};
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


test('migrated drafts preserve offers but new tournaments report the current catalogue',()=>{
  const old=g.drawOffer(g.initialState(),g.random(8));delete old.difficulty;old.catalogueRelease=catalogue.metadata.compatibleReleases[0];
  const restored=g.restoreSave(old);assert.ok(restored);assert.deepEqual(restored.offer,old.offer);
  const completed=g.quickSim(restored,475);assert.equal(completed.difficulty,'grandmaster');assert.ok(g.validSave(completed));
  assert.equal(snapshotRun(completed).catalogueRelease,catalogue.metadata.release);
});


test('registered previous difficulty fields resume with the same next round after selection tuning',()=>{
  const fixture=JSON.parse(readFileSync(new URL('./fixtures/difficulty-policy-1.json',import.meta.url)));
  for(const {game,nextRoundHash} of fixture.rows){
    const before=structuredClone(game),restored=g.restoreSave(game);assert.deepEqual(game,before);
    // A later catalogue or rules identity rejects the registered field instead of replaying it.
    if(game.catalogueRelease!==g.CATALOGUE.release||game.rulesVersion!==g.RULES_VERSION){assert.equal(restored,null);continue;}
    assert.ok(restored);assert.equal(restored.tournament.opponentPolicy,PREVIOUS_OPPONENT_POLICY);
    assert.deepEqual(restored.tournament.teams,game.tournament.teams);
    const play=()=>g.simulateRound(g.applyRecommendedLineup(restored.tournament)),next=play();
    assert.deepEqual(play(),next);
    const normalized=JSON.parse(JSON.stringify(next.rounds[0],(_key,value)=>typeof value==='number'&&!Number.isInteger(value)?Number(value.toPrecision(12)):value));
    assert.equal(createHash('sha256').update(JSON.stringify(normalized)).digest('hex'),nextRoundHash);
  }
});

test('round robin changes selection only; Swiss and Grandmaster fields retain their previous registration',()=>{
  const second='historical-fields-2';
  for(let seed=0;seed<20;seed++)for(const difficulty of DIFFICULTIES){
    const old=tournamentOpponents(difficulty,49,seed,false,PREVIOUS_OPPONENT_POLICY),previous=tournamentOpponents(difficulty,49,seed,false,second);
    assert.deepEqual(previous,old);
    if(difficulty==='grandmaster')assert.deepEqual(tournamentOpponents(difficulty,11,seed,false,PREVIOUS_OPPONENT_POLICY),tournamentOpponents(difficulty,11,seed,false,second));
  }
  const early=tournamentOpponents('master',11,1),swiss=tournamentOpponents('master',49,1);
  assert.equal(new Set(early.map(t=>t.code)).size,11);
  const counts=new Map();for(const t of swiss)counts.set(t.code,(counts.get(t.code)??0)+1);
  assert.ok([...counts.values()].every(n=>n<=2));assert.ok([...counts.values()].some(n=>n===2));
});

test('the current policy changes only Swiss Normal registration; earlier policies keep theirs',()=>{
  assert.deepEqual(OPPONENT_POLICIES,['historical-fields-1','historical-fields-2','historical-fields-3']);
  assert.equal(OPPONENT_POLICY,'historical-fields-3');
  for(const policy of OPPONENT_POLICIES)assert.ok(validOpponentPolicy(policy));
  for(const policy of ['historical-fields-4','legacy-alltime-3',undefined,null])assert.equal(validOpponentPolicy(policy),false);
  assert.throws(()=>tournamentOpponents('normal',49,1,false,'historical-fields-4'),/Invalid opponent policy/);
  let changed=0;
  for(let seed=0;seed<20;seed++){
    for(const difficulty of DIFFICULTIES)for(const count of difficulty==='normal'?[11]:[49,11])
      assert.deepEqual(tournamentOpponents(difficulty,count,seed),tournamentOpponents(difficulty,count,seed,false,'historical-fields-2'));
    const field=tournamentOpponents('normal',49,seed);
    if(JSON.stringify(field)!==JSON.stringify(tournamentOpponents('normal',49,seed,false,'historical-fields-2')))changed++;
    assert.equal(field.length,49);assert.equal(new Set(field.map(t=>t.code)).size,49);
    const people=field.flatMap(t=>t.players.map(id=>g.playerById(id).personId));assert.equal(new Set(people).size,people.length);
  }
  assert.ok(changed>=18,`${changed} of 20 Swiss Normal fields changed`);
});

test('a registered historical-fields-2 Swiss Normal tournament keeps its field and replays exactly',()=>{
  const seed=9031;
  let t=g.startTournament(draft.squad,draft.teamName,seed,draft.traits,draft.profiles,'swiss','normal','historical-fields-2');
  const field=tournamentOpponents('normal',49,seed,false,'historical-fields-2').map(o=>o.id);
  assert.deepEqual(t.teams.slice(1).map(team=>team.id),field);
  assert.notDeepEqual(g.startTournament(draft.squad,draft.teamName,seed,draft.traits,draft.profiles,'swiss','normal').teams.map(team=>team.id),t.teams.map(team=>team.id));
  for(let i=0;i<3;i++)t=g.simulateRound(g.applyRecommendedLineup(t));
  const saved=JSON.parse(JSON.stringify({...draft,phase:'tournament',difficulty:'normal',tournament:t}));
  assert.ok(g.validSave(saved));assert.deepEqual(g.restoreSave(saved).tournament,saved.tournament);
  assert.deepEqual(JSON.parse(JSON.stringify(replayTournament(saved.tournament))),saved.tournament);
});

test('registered IDs, tie order and fifth boards match the source SQL field in both formats', async () => {
  const {sqlPools, expectedField} = await import('../scripts/opposition-fields.mjs');
  const db = openDatabase(':memory:');
  let pools;
  try { pools = await sqlPools(db, catalogue); } finally { db.close(); }
  for (const count of [11, 49]) for (const difficulty of DIFFICULTIES) {
    for (const seed of [0x544f5552, (0x544f5552 + 20000 * 1009) >>> 0]) {
      const actual = tournamentOpponents(difficulty, count, seed);
      const expected = expectedField(pools, count, difficulty, seed);
      assert.deepEqual(actual.map(t => [t.id, t.code, t.players]),
        expected.map(t => [t.id, t.code, t.players]));
      assert.deepEqual(actual.map(t => t.players.slice(0, 4).reduce((sum, id) => sum + g.playerById(id).rating, 0)),
        expected.map(t => t.total));
    }
  }
});
