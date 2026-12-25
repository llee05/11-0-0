import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import * as g from '../dist/engine.js';
import {snapshotRun,parseRunHistory,serializeRunHistory,keepBestRuns,validRun} from '../dist/run-history.js';
import {parseCareer,careerRecord,careerStats,addCareerRecord,writeCareer,readCareer,CAREER_KEY} from '../dist/career.js';
import {parseBackup,serializeBackup} from '../dist/portable-save.js';
import {compareRunReports} from '../dist/run-comparison.js';
import {recoverCompletedSave} from '../dist/browser-saves.js';

// Real version-four saves and version-one exports captured before removing the
// mode. The pinned bytes and next-round oracle come from d771e6f, not this engine.
const raw=gunzipSync(readFileSync(new URL('./fixtures/legacy-daily.json.gz',import.meta.url)));
assert.equal(createHash('sha256').update(raw).digest('hex'),'8179db86ef11f3e729a174758bc5f34ba2f8f63826ea931d83b2b005e0c663fe');
const fixture=JSON.parse(raw), oldRuns=JSON.parse(fixture.history).runs;
const db=openDatabase(':memory:');g.configureCatalogue(await readCatalogue(db));db.close();
const withoutDaily=({daily,...record})=>record;
// The saves restore only under the identity they were captured with. A later catalogue or
// rules identity rejects them by design; the last test then checks they survive as reports.
const current=fixture.draft.catalogueRelease===g.CATALOGUE.release&&fixture.draft.rulesVersion===g.RULES_VERSION;
const retired=!current&&'the captured identity is retired; see the recovery test';
const normalize=value=>JSON.parse(JSON.stringify(value,(_k,v)=>typeof v==='number'&&!Number.isInteger(v)?Number(v.toPrecision(12)):v));
const memory=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};};
// Identity-independent checks still run after retirement, on the same picks under the
// current identity: the draft as saved, and the tournament replayed to the same round.
const currentIdentity={rulesVersion:g.RULES_VERSION,catalogueRelease:g.CATALOGUE.release};
const currentDraft=()=>current?structuredClone(fixture.draft):{...structuredClone(fixture.draft),...currentIdentity};
const currentActive=()=>{
  if(current)return structuredClone(fixture.active);
  const {challenge,...old}=structuredClone(fixture.active);
  let t=g.startTournament(old.squad,old.teamName,old.tournament.seed,old.traits,old.profiles,old.format,old.difficulty);
  while(t.round<old.tournament.round)t=g.simulateRound(g.applyRecommendedLineup(t));
  return {...old,...currentIdentity,tournament:t};
};

test('a saved daily draft resumes as an ordinary draft with every pick and outstanding assignment',()=>{
  const draft=currentDraft(),before=structuredClone(draft),restored=g.restoreSave(draft);
  assert.ok(restored);assert.ok(g.validSave(restored));assert.deepEqual(draft,before);
  const {challenge,...ordinary}=before;
  assert.deepEqual(restored,ordinary);
  assert.deepEqual(g.restoreSave(JSON.parse(JSON.stringify(restored))),ordinary);
  assert.deepEqual(g.drawOffer(restored,g.random(7)),g.drawOffer(ordinary,g.random(7)));
  const completed=g.completeDraft(restored,g.random(9));
  for(const id of before.squad.filter(Boolean)){
    assert.ok(completed.squad.includes(id));assert.equal(completed.traits[id],before.traits[id]);
    assert.deepEqual(completed.profiles[id],before.profiles[id]);
  }
  const result=g.quickSim(restored,124);
  assert.ok(g.validSave(result));assert.equal(result.tournament.seed,124);
  assert.equal(Object.hasOwn(result,'challenge'),false);
});

test('a played daily tournament retains its exact field, seed, readiness and next round',{skip:retired},()=>{
  const before=structuredClone(fixture.active),restored=g.restoreSave(fixture.active);
  assert.ok(restored);assert.ok(g.validSave(restored));assert.deepEqual(fixture.active,before);
  assert.equal(Object.hasOwn(restored,'challenge'),false);
  assert.deepEqual(restored.tournament,before.tournament);
  const next=g.simulateRound(g.applyRecommendedLineup(restored.tournament));
  const normalized=normalize(next.rounds.at(-1));
  assert.equal(createHash('sha256').update(JSON.stringify(normalized)).digest('hex'),fixture.nextRoundHash);
  let t=restored.tournament;
  while(t.round<11)t=g.simulateRound(g.applyRecommendedLineup(t));
  const completed={...restored,phase:'results',tournament:t};
  assert.ok(g.validSave(completed));assert.deepEqual(normalize(t),normalize(fixture.completed.tournament));
});

test('completed daily saves keep their archived ID across reload, export and history recovery',{skip:retired},()=>{
  const before=structuredClone(fixture.completed),restored=g.restoreSave(fixture.completed);
  assert.ok(restored);assert.ok(g.validSave(restored));assert.deepEqual(fixture.completed,before);
  assert.equal(Object.hasOwn(restored,'challenge'),false);
  assert.equal(restored.completedRunId,fixture.completedRunId);
  assert.deepEqual(restored.tournament,before.tournament);
  const run=snapshotRun(restored,oldRuns[0].completedAt);
  assert.deepEqual(run,withoutDaily(oldRuns[0]));
  const reloaded=g.restoreSave(JSON.parse(JSON.stringify(restored)));
  assert.equal(snapshotRun(reloaded).id,fixture.completedRunId);
  assert.equal(snapshotRun(fixture.completed).id,fixture.completedRunId);
  const history=parseRunHistory(fixture.history),career=parseCareer(fixture.career);
  assert.strictEqual(keepBestRuns(history,run),history);
  assert.strictEqual(addCareerRecord(career,careerRecord(run)),career);
  assert.equal(parseBackup(serializeBackup(reloaded,history)).game.completedRunId,fixture.completedRunId);
  for(const completedRunId of ['',null,123,'wrong-id','1-ab'])assert.equal(g.validSave({...restored,completedRunId}),false);
  assert.equal(g.validSave({...g.initialState(),completedRunId:fixture.completedRunId}),false);
});

test('old Best runs and Career retain ordinary completed records, achievements and difficulty attribution',()=>{
  const runs=parseRunHistory(fixture.history),career=parseCareer(fixture.career);
  assert.deepEqual(runs.map(r=>r.id).sort(),oldRuns.map(r=>r.id).sort());
  for(const old of oldRuns)assert.deepEqual(runs.find(r=>r.id===old.id),withoutDaily(old));
  assert.deepEqual(career.records,JSON.parse(fixture.career).records.map(withoutDaily));
  assert.ok(runs.every(validRun));assert.ok(career.records.every(r=>!Object.hasOwn(r,'daily')));
  for(const difficulty of ['normal','grandmaster']){
    const stats=careerStats(career,difficulty);
    assert.equal(stats.played,1);assert.equal(stats.matches.w+stats.matches.d+stats.matches.l,11);
    assert.equal(stats.boards.w+stats.boards.d+stats.boards.l,44);
  }
  assert.equal(careerStats(career).played,2);
  const compared=compareRunReports(...runs);
  assert.ok(compared.runs.every(r=>r.fieldSize===50 && !Object.hasOwn(r,'dailyDate')));
  assert.equal(compared.runs[0].rounds.at(-1).totalMatchPoints,runs[0].summary.mp);
  const storage=memory();storage.setItem(CAREER_KEY,fixture.career);
  writeCareer(storage,runs.map(careerRecord));
  assert.equal(readCareer(storage).records.length,2);
  // Different completed runs now count independently, even if obsolete metadata
  // claims the same date and difficulty. Identical content IDs still deduplicate.
  const replay={...JSON.parse(fixture.career).records[0],id:'another-completion'};
  assert.equal(addCareerRecord(career,replay).records.length,3);
  const merged=writeCareer(storage,[replay]);
  assert.equal(merged.records.length,3);assert.ok(merged.records.every(r=>!Object.hasOwn(r,'daily')));
  assert.deepEqual(parseRunHistory(serializeRunHistory(runs)),runs);
});

test('old portable backups import the active game and independent daily reports without losses',{skip:retired},()=>{
  const parsed=parseBackup(fixture.backup);
  assert.equal(parsed.compatible,true);assert.equal(parsed.hasGame,true);
  assert.deepEqual(parsed.game,g.restoreSave(fixture.active));
  assert.deepEqual(parsed.runs,parseRunHistory(fixture.history));
  const merged=parsed.runs.reduce(keepBestRuns,parseRunHistory(fixture.history));
  assert.equal(merged.length,2);
  const roundtrip=parseBackup(serializeBackup(parsed.game,merged));
  assert.deepEqual(roundtrip.game,parsed.game);assert.deepEqual(roundtrip.runs,parsed.runs);
  const completed=JSON.parse(fixture.backup);completed.game=fixture.completed;
  assert.equal(snapshotRun(parseBackup(JSON.stringify(completed)).game).id,fixture.completedRunId);
  // Independent reports remain importable when an active game is incompatible.
  completed.game={...fixture.active,rulesVersion:'older-rules'};
  const incompatible=parseBackup(JSON.stringify(completed));
  assert.equal(incompatible.compatible,false);assert.equal(incompatible.game,null);assert.equal(incompatible.runs.length,2);
  const malformed=JSON.parse(fixture.backup);malformed.game.tournament.teams[0].mp++;
  assert.throws(()=>parseBackup(JSON.stringify(malformed)),/malformed/);
  const invalid=structuredClone(oldRuns[0]);invalid.summary.mp++;
  assert.equal(validRun(invalid),false);
});


test('save validation accepts machine roundoff but rejects changed probabilities and malformed values',()=>{
  const valid=currentActive(),rounded=structuredClone(valid);
  rounded.tournament.rounds[0][0].boards[0].probabilities.win+=Number.EPSILON;
  assert.ok(g.validSave(rounded));assert.ok(g.restoreSave(rounded));
  for(const value of [rounded.tournament.rounds[0][0].boards[0].probabilities.win+1e-12,NaN,Infinity,null,'0.5',-Number.EPSILON,1+Number.EPSILON]){
    const corrupt=structuredClone(valid);
    corrupt.tournament.rounds[0][0].boards[0].probabilities.win=value;
    assert.equal(g.validSave(corrupt),false);
  }
});

test('after the captured identity retires, legacy saves are rejected unchanged and survive as reports',{skip:current&&'the captured identity is current'},()=>{
  for(const key of ['draft','active','completed']){
    const before=structuredClone(fixture[key]);assert.equal(g.restoreSave(fixture[key]),null,key);assert.equal(g.validSave(fixture[key]),false,key);assert.deepEqual(fixture[key],before,key);
  }
  const history=parseRunHistory(fixture.history),career=parseCareer(fixture.career);
  assert.deepEqual(recoverCompletedSave(fixture.completed,history,career.records),{run:null,record:null});
  const fresh=recoverCompletedSave(fixture.completed,[],[],oldRuns[0].completedAt);
  assert.deepEqual(fresh.run,withoutDaily(oldRuns[0]));assert.deepEqual(fresh.record,careerRecord(fresh.run));
  const parsed=parseBackup(fixture.backup);
  assert.equal(parsed.compatible,false);assert.equal(parsed.hasGame,true);assert.equal(parsed.game,null);assert.deepEqual(parsed.runs,history);
});
