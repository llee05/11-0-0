import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import * as g from '../dist/engine.js';
import {parseRunHistory,serializeRunHistory,keepBestRuns,validRun,HISTORY_VERSION} from '../dist/run-history.js';
import {parseCareer,careerRecord,addCareerRecord} from '../dist/career.js';
import {parseBackup,serializeBackup} from '../dist/portable-save.js';
import {preserveBackup,preservedBackups,recoverCompletedSave,completedReport,sameReport,MAX_BACKUPS} from '../dist/browser-saves.js';
import {OPPONENT_POLICY} from '../dist/tournament-difficulties.js';
import {RANKED_VERSION} from '../dist/ranked-protocol.js';
import {snapshotRun} from '../dist/run-history.js';
import {GUARD_FIELDS,quickSimSeed} from '../scripts/ruleset-guard.mjs';

// Version-4 saves, reports and a portable export captured with
// scripts/capture-save-fixtures.mjs at the release-pass coordinator commit
// (0a6038d), before any release-pass catalogue or rules change. Later
// identities must back them up or record them; they never restore silently.
const raw=gunzipSync(readFileSync(new URL('./fixtures/release-pass-saves.json.gz',import.meta.url)));
assert.equal(createHash('sha256').update(raw).digest('hex'),'e78dc9fabf005adf753da04dc68e6c70a39bc1d27757933d185f222b4cc2efaa');
const fixture=JSON.parse(raw),saves=Object.fromEntries(Object.entries(fixture.saves).map(([k,v])=>[k,JSON.parse(v)]));
const db=openDatabase(':memory:');g.configureCatalogue(await readCatalogue(db));db.close();
const current={catalogueRelease:g.CATALOGUE.release,rulesVersion:g.RULES_VERSION,opponentPolicy:OPPONENT_POLICY,
  rankedVersion:RANKED_VERSION,saveVersion:g.SAVE_VERSION,historyVersion:HISTORY_VERSION};
const unchanged=fixture.identity.catalogueRelease===current.catalogueRelease&&fixture.identity.rulesVersion===current.rulesVersion;
const memory=()=>{const map=new Map();return {map,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v))};};
// Changing both identity fields makes any captured save incompatible on every branch.
const retired=game=>({...game,catalogueRelease:'0'.repeat(64),rulesVersion:`${game.rulesVersion}/retired`});

test('the captured coordinator saves are complete version-4 games under one recorded identity',()=>{
  assert.equal(fixture.identity.saveVersion,4);assert.equal(fixture.identity.historyVersion,1);
  assert.equal(fixture.identity.rulesVersion,'career-traits-6/squad-profiles-4/olympiad-8/competitive-draft-1/era-balanced-1');
  assert.equal(fixture.identity.opponentPolicy,'historical-fields-2');
  assert.deepEqual(Object.keys(saves),['draft','active','completed','completedRoundRobin','ranked']);
  assert.deepEqual(Object.values(saves).map(s=>s.phase),['draft','tournament','results','results','tournament']);
  assert.equal(saves.draft.squad.filter(Boolean).length,2);assert.ok(saves.draft.offer);
  assert.equal(saves.active.tournament.round,5);assert.equal(saves.ranked.tournament.round,3);
  assert.equal(saves.ranked.ranked.catalogueRelease,fixture.identity.catalogueRelease);
  for(const s of Object.values(saves)){assert.equal(s.version,4);assert.equal(s.catalogueRelease,fixture.identity.catalogueRelease);assert.equal(s.rulesVersion,fixture.identity.rulesVersion);}
  // Storage formats are unchanged in this pass; only rules or catalogue may differ.
  assert.equal(current.saveVersion,fixture.identity.saveVersion);assert.equal(current.historyVersion,fixture.identity.historyVersion);
});

test('captured saves restore exactly under their own identity and are rejected under any other',()=>{
  for(const [name,saved] of Object.entries(saves)){
    const before=structuredClone(saved);
    if(unchanged){assert.deepEqual(g.restoreSave(saved),saved,name);assert.equal(g.validSave(saved),true,name);}
    else{assert.equal(g.restoreSave(saved),null,name);assert.equal(g.validSave(saved),false,name);}
    assert.equal(g.restoreSave(retired(saved)),null,name);
    assert.deepEqual(saved,before,`${name} was mutated`);
  }
});

test('independent Best runs, Career records and portable backups stay readable across identities',()=>{
  const runs=parseRunHistory(fixture.history),career=parseCareer(fixture.career);
  assert.equal(runs.length,1);assert.equal(career.records.length,1);assert.ok(runs.every(validRun));
  assert.equal(runs[0].rulesVersion,fixture.identity.rulesVersion);assert.equal(runs[0].catalogueRelease,fixture.identity.catalogueRelease);
  assert.equal(serializeRunHistory(runs),fixture.history);
  const backup=parseBackup(fixture.backup);
  assert.deepEqual(backup.runs,runs);assert.deepEqual(backup.career,career);assert.equal(backup.hasGame,true);
  assert.equal(backup.compatible,unchanged);assert.deepEqual(backup.game,unchanged?saves.active:null);
  // A records-only export from the current app merges the archived report unchanged.
  const merged=parseBackup(serializeBackup(null,runs,'2026-12-25T00:00:00.000Z',career));
  assert.deepEqual(merged.runs,runs);assert.deepEqual(merged.career,career);
});

test('each distinct incompatible save keeps its own backup instead of overwriting the last one',()=>{
  const storage=memory(),key='11-0-0:save:v4:backup';
  const copies=Object.values(fixture.saves).map(s=>JSON.stringify(retired(JSON.parse(s))));
  assert.deepEqual(copies.map(raw=>preserveBackup(storage,key,raw)),[key,`${key}:2`,`${key}:3`,`${key}:4`,`${key}:5`]);
  assert.equal(preserveBackup(storage,key,copies[2]),`${key}:3`);
  assert.deepEqual(preservedBackups(storage,key),copies);
  assert.equal(storage.map.size,5);
  const full=memory();for(let i=0;i<MAX_BACKUPS;i++)preserveBackup(full,key,`copy ${i}`);
  assert.throws(()=>preserveBackup(full,key,'one more'),/Too many preserved backups/);
  assert.equal(full.getItem(key),'copy 0');
});

test('an incompatible completed save is recorded once, labelled with its own identity, before backup',()=>{
  const runs=parseRunHistory(fixture.history),career=parseCareer(fixture.career);
  for(const game of [saves.draft,saves.active,saves.ranked].map(retired))assert.equal(recoverCompletedSave(game,runs,career.records),null);
  assert.equal(recoverCompletedSave({phase:'results',tournament:{round:11}},runs,career.records),null);
  assert.equal(recoverCompletedSave(undefined,runs,career.records),null);
  // The Swiss result was never recorded: both a report and a Career record are added.
  const swiss=recoverCompletedSave(saves.completed,runs,career.records,fixture.completedAt);
  assert.ok(swiss.run&&swiss.record);assert.ok(validRun(swiss.run));
  assert.equal(swiss.run.rulesVersion,fixture.identity.rulesVersion);assert.equal(swiss.run.catalogueRelease,fixture.identity.catalogueRelease);
  assert.equal(swiss.run.seed,saves.completed.tournament.seed);assert.equal(swiss.run.teamName,'Fixture Swiss');
  if(unchanged)assert.equal(swiss.run.id,fixture.completedRunId);
  const nextRuns=keepBestRuns(runs,swiss.run),nextCareer=addCareerRecord(career,swiss.record);
  assert.equal(nextRuns.length,2);assert.equal(nextCareer.records.length,2);
  assert.deepEqual(recoverCompletedSave(saves.completed,nextRuns,nextCareer.records,fixture.completedAt),{run:null,record:null});
  // The round robin result is already recorded and is matched by its tournament,
  // even when current catalogue or trait text would give it a new report ID.
  const recorded=recoverCompletedSave(saves.completedRoundRobin,runs,career.records);
  assert.deepEqual(recorded,{run:null,record:null});
  const renamed={...completedReport(saves.completedRoundRobin),id:'changed-id'};
  assert.ok(sameReport(renamed,runs[0]));assert.ok(!sameReport({...renamed,seed:renamed.seed+1},runs[0]));
  assert.notEqual(careerRecord(renamed).id,career.records[0].id);
});

// Release-pass QA seeds: the guard Quick Sim seed for each field, plus difficulty-audit
// draft indices (draft seed 0x44524146 + i·997, tournament seed 0x544f5552 + i·1009).
// The default run checks index 0; FULL_TEST=1 checks indices 0–63 and replays each twice.
const qaIndices=process.env.FULL_TEST?Array.from({length:64},(_,i)=>i):[0];
const qaGame=(field,index)=>g.quickSim({...g.completeDraft(g.initialState(),g.random((0x44524146+Math.imul(index,997))>>>0)),
  difficulty:field.difficulty,format:field.format},(0x544f5552+Math.imul(index,1009))>>>0);
test('QA-seed games validate, survive reload and export, and become reports once incompatible',()=>{
  for(const [i,field] of GUARD_FIELDS.entries()){
    const cases=[['guard',()=>g.quickSim({...g.initialState(),difficulty:field.difficulty,...(field.format==='swiss'?{}:{format:field.format})},quickSimSeed(i))],
      ...qaIndices.map(index=>[`draft ${index}`,()=>qaGame(field,index)])];
    for(const [label,play] of cases){
      const name=`${field.difficulty}/${field.format} ${label}`,game=play();
      assert.ok(g.validSave(game),name);assert.equal(game.phase,'results',name);assert.equal(game.tournament.round,game.tournament.rounds.length,name);
      if(process.env.FULL_TEST)assert.deepEqual(play(),game,`${name} replays identically`);
      const json=JSON.stringify(game),restored=g.restoreSave(JSON.parse(json));
      assert.deepEqual(restored,game,name);assert.equal(JSON.stringify(restored),json,name);
      const run=snapshotRun(game,fixture.completedAt);assert.ok(validRun(run),name);
      const backup=parseBackup(serializeBackup(game,[run],fixture.completedAt,addCareerRecord(parseCareer(null),careerRecord(run))));
      assert.ok(backup.compatible,name);assert.deepEqual(backup.game,game,name);assert.deepEqual(backup.runs,[run],name);
      const old=retired(game);assert.equal(g.restoreSave(old),null,name);
      const recovered=recoverCompletedSave(old,[],[],fixture.completedAt);
      assert.ok(recovered?.run&&validRun(recovered.run)&&recovered.record,`${name} is recorded once incompatible`);
      assert.equal(recovered.run.rulesVersion,old.rulesVersion,name);
      assert.deepEqual(recoverCompletedSave(old,[recovered.run],[recovered.record],fixture.completedAt),{run:null,record:null},name);
    }
  }
});
