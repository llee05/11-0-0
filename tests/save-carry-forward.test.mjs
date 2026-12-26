import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import * as engine from '../dist/engine.js';
import {carryForward,carriedForward} from '../dist/engine-save.js';
import {replayTournament} from '../dist/engine-tournament.js';
import {SAVE_UPGRADES} from '../dist/engine-rules.js';
// Carry-forward helpers live beside the engine API; engine.js exports stay unchanged.
const extra={carryForward,carriedForward,replayTournament,SAVE_UPGRADES};
const g=new Proxy(engine,{get:(target,key)=>Object.hasOwn(extra,key)?extra[key]:target[key]});
import {parseBackup,serializeBackup} from '../dist/portable-save.js';
import {OPPONENT_POLICY,validOpponentPolicy} from '../dist/tournament-difficulties.js';
import {RANKED_VERSION} from '../dist/ranked-protocol.js';
import {HISTORY_VERSION} from '../dist/run-history.js';
import {TRAITS} from '../dist/trait-data.js';
import {careerProfile} from '../dist/traits.js';
import {captureSaves} from '../scripts/capture-active-saves.mjs';
import {checkProbe} from '../scripts/audit-carry-forward.mjs';
import {withinRoundoff} from './machine-roundoff.mjs';

// Active saves captured with scripts/capture-active-saves.mjs on the polish-pass
// coordinator branch, whose replay identity equals main 68dd9db. After any rules
// or catalogue change they must either carry forward exactly or be listed as an
// approved retirement: an identity change never strands them by accident.
const raw=gunzipSync(readFileSync(new URL('./fixtures/polish-pass-saves.json.gz',import.meta.url)));
assert.equal(createHash('sha256').update(raw).digest('hex'),'3acd8f30c512bf699103c1497ae6beb80881b4f7c4ad37ba259e65b64cb4a5ce');
const fixture=JSON.parse(raw),saves=Object.fromEntries(Object.entries(fixture.saves).map(([k,v])=>[k,JSON.parse(v)]));
const db=openDatabase(':memory:');g.configureCatalogue(await readCatalogue(db));db.close();
// The same saves captured under the current identity, for checks that must hold on every branch.
const fresh=Object.fromEntries(Object.entries((await captureSaves()).saves).map(([k,v])=>[k,JSON.parse(v)]));
const current={catalogueRelease:g.CATALOGUE.release,rulesVersion:g.RULES_VERSION};
const unchanged=fixture.identity.catalogueRelease===current.catalogueRelease&&fixture.identity.rulesVersion===current.rulesVersion;
const json=value=>JSON.parse(JSON.stringify(value));
// Label a current save with an earlier identity and list that identity.
const OLD='career-traits-0/squad-profiles-0/olympiad-0/competitive-draft-0/era-balanced-0';
const older=game=>({...json(game),rulesVersion:OLD});
const listed=phases=>[{rulesVersion:OLD,catalogueRelease:current.catalogueRelease,phases}];
const own=game=>game.tournament.teams.find(team=>team.id==='YOU');

test('the captured saves cover every active phase under one recorded identity',()=>{
  assert.deepEqual(fixture.identity,{catalogueRelease:'92effab596514e112d7e27b169b0e3b18d99d8aa22d6baca08cc2c78182f97be',
    rulesVersion:'career-traits-7/squad-profiles-4/olympiad-9/competitive-draft-2/era-balanced-1',opponentPolicy:'historical-fields-2',
    rankedVersion:1,saveVersion:4,historyVersion:1});
  assert.deepEqual(Object.keys(saves),['draft','draftComplete','start','active','activeRoundRobin','late','completed','ranked']);
  assert.deepEqual(Object.values(saves).map(s=>s.phase),['draft','draft','tournament','tournament','tournament','tournament','results','tournament']);
  assert.deepEqual(['start','active','activeRoundRobin','late','ranked'].map(k=>saves[k].tournament.round),[0,5,6,10,3]);
  assert.equal(saves.draft.squad.filter(Boolean).length,2);assert.ok(saves.draft.offer);
  assert.equal(saves.draftComplete.squad.filter(Boolean).length,5);
  assert.equal(saves.activeRoundRobin.format,'round-robin');
  for(const s of Object.values(saves)){assert.equal(s.catalogueRelease,fixture.identity.catalogueRelease);assert.equal(s.rulesVersion,fixture.identity.rulesVersion);}
});

test('captured saves restore unchanged under their own identity and are never mutated',()=>{
  for(const [name,saved] of Object.entries(saves)){
    const before=structuredClone(saved),restored=g.restoreSave(saved);
    // A newer opponent policy keeps registered tournaments, but a ranked ticket is
    // bound to the server identity it was issued under, so that save no longer restores.
    if(unchanged&&fixture.identity.opponentPolicy!==OPPONENT_POLICY&&saved.ranked)assert.equal(restored,null,name);
    else if(unchanged){assert.deepEqual(restored,saved,name);assert.equal(g.carriedForward(saved,restored),false,name);}
    assert.deepEqual(saved,before,`${name} was mutated`);
  }
});

test('an identity change lists the captured identity, and every captured active save carries forward or has approval',{skip:unchanged&&'identity unchanged'},()=>{
  const entry=g.SAVE_UPGRADES.find(u=>u.rulesVersion===fixture.identity.rulesVersion&&u.catalogueRelease===fixture.identity.catalogueRelease);
  assert.ok(entry,`The replay identity changed from ${JSON.stringify(fixture.identity)}. Add it to SAVE_UPGRADES in dist/engine-rules.js `+
    'with both active phases (docs/polish-pass-plan.md#save-compatibility).');
  const retiring=[];
  for(const [name,saved] of Object.entries(saves)){
    const restored=g.restoreSave(saved);
    if(saved.phase==='results'||saved.ranked){assert.equal(restored,null,name);continue;}
    if(!restored){retiring.push(name);continue;}
    assert.ok(entry.phases.includes(saved.phase),name);
    assert.equal(restored.rulesVersion,current.rulesVersion);assert.equal(restored.catalogueRelease,current.catalogueRelease);
    assert.equal(g.carriedForward(saved,restored),true);
    assert.deepEqual({...restored,rulesVersion:saved.rulesVersion,catalogueRelease:saved.catalogueRelease},saved,name);
  }
  // Retiring active saves is the captain's decision, recorded in the entry.
  if(retiring.length)assert.ok(typeof entry.approval==='string'&&entry.approval.length>0,
    `These captured active saves would no longer continue: ${retiring.join(', ')}. That needs the captain’s approval before `+
    'integration; record it in the entry’s approval field (docs/polish-pass-plan.md#save-compatibility).');
});

test('the current rules replay every captured tournament exactly',{skip:!unchanged&&'identity changed'},()=>{
  // Key order can differ (ranked drafts register an unsorted squad); values may not,
  // beyond the last-bit roundoff between V8 lines that carryForward also accepts.
  for(const name of ['start','active','activeRoundRobin','late','ranked']){
    const expected=saves[name].tournament;
    assert.deepEqual(withinRoundoff(json(g.replayTournament(expected)),expected),expected,name);
  }
});

test('listed draft and tournament saves carry forward to the current identity unchanged',()=>{
  for(const name of ['draft','draftComplete','start','active','activeRoundRobin','late']){
    const saved=older(fresh[name]),before=structuredClone(saved),restored=g.carryForward(saved,listed(['draft','tournament']));
    assert.ok(restored,name);
    assert.deepEqual(restored,json(fresh[name]),name);
    assert.equal(g.validSave(restored),true,name);
    assert.equal(g.carriedForward(saved,restored),true,name);
    assert.deepEqual(saved,before,`${name} was mutated`);
  }
});

test('unlisted identities, unlisted phases, results and ranked saves never carry forward',()=>{
  const active=older(fresh.active),draft=older(fresh.draft);
  assert.equal(g.carryForward(active),null);assert.equal(g.restoreSave(active),null);
  assert.equal(g.carryForward(active,listed(['draft'])),null);
  assert.equal(g.carryForward(draft,listed(['tournament'])),null);
  assert.equal(g.carryForward({...draft,catalogueRelease:'0'.repeat(64)},listed(['draft'])),null);
  assert.equal(g.carryForward(older(fresh.completed),listed(['draft','tournament','results'])),null);
  assert.equal(g.carryForward(older(fresh.ranked),listed(['draft','tournament'])),null);
  // Legacy, retired daily, other save versions and malformed input keep their existing paths.
  const {difficulty,...legacy}=draft;
  assert.equal(g.carryForward(legacy,listed(['draft'])),null);
  assert.equal(g.carryForward({...draft,challenge:{date:'2026-12-01'}},listed(['draft'])),null);
  assert.equal(g.carryForward({...draft,version:3},listed(['draft'])),null);
  for(const value of [undefined,null,0,'save',[]])assert.equal(g.carryForward(value,listed(['draft'])),null);
  // The current identity never goes through carry-forward.
  assert.equal(g.carryForward(fresh.active,[{...current,phases:['tournament']}]),null);
  assert.equal(g.carriedForward(fresh.active,g.restoreSave(fresh.active)),false);
});

test('a tournament the current rules would not reproduce stays with its recorded identity',()=>{
  // A different opponent trait still validates, but it is not the seeded roll.
  const start=older(fresh.start),traits=TRAITS.map(trait=>trait.id);
  const team=start.tournament.teams.find(t=>t.id!=='YOU'&&t.players.some(id=>!careerProfile(g.playerById(id))));
  const id=team.players.find(id=>!careerProfile(g.playerById(id)));
  team.traits[id]=traits.find(trait=>trait!==team.traits[id]);
  assert.equal(g.validSave({...start,rulesVersion:current.rulesVersion}),true);
  assert.equal(g.carryForward(start,listed(['tournament'])),null);
  // So does a save that no longer validates under the current rules.
  const active=older(fresh.active);own(active).name='Renamed';
  assert.equal(g.carryForward(active,listed(['tournament'])),null);
});

test('manual board orders and reserve changes replay exactly in both formats',()=>{
  for(const [format,difficulty] of [['swiss','normal'],['round-robin','master']]){
    const draft=g.completeDraft({...g.initialState(),difficulty,format},g.random(0x43415252));
    let t=g.startTournament(draft.squad,draft.teamName,0x46525744,draft.traits,draft.profiles,format,difficulty);
    for(let round=0;round<4;round++){
      t=round%2?g.applyRecommendedLineup(g.rotateReserve(t,round)):g.setBoardOrder(t,[t.squad[3],t.squad[2],t.squad[1],t.squad[0]]);
      t=g.simulateRound(t);
      const game={...draft,phase:'tournament',tournament:t};
      assert.deepEqual(json(g.replayTournament(json(t))),json(t),`${format} round ${round+1}`);
      assert.deepEqual(g.carryForward(older(game),listed(['tournament'])),json(game));
    }
  }
});

test('portable imports restore earlier games only through carry-forward',()=>{
  const file=JSON.parse(serializeBackup(null,[],'2026-12-25T00:00:00.000Z'));
  const backup=game=>parseBackup(JSON.stringify({...file,game}));
  assert.deepEqual(backup(json(fresh.active)).game,json(fresh.active));
  // SAVE_UPGRADES does not list the earlier identity, so the game is not imported.
  assert.deepEqual([backup(older(fresh.active)).game,backup(older(fresh.active)).compatible],[null,false]);
  assert.ok(Object.isFrozen(g.SAVE_UPGRADES));
  for(const entry of g.SAVE_UPGRADES){
    assert.match(entry.catalogueRelease,/^[0-9a-f]{64}$/);assert.equal(typeof entry.rulesVersion,'string');
    assert.ok(entry.phases.every(phase=>['draft','tournament'].includes(phase)));
    assert.ok(entry.rulesVersion!==current.rulesVersion||entry.catalogueRelease!==current.catalogueRelease);
    assert.ok(entry.approval===undefined||typeof entry.approval==='string'&&entry.approval.length>0);
  }
});

test('the save probe reports each carry-forward reason without changing the saves',()=>{
  const where=(game,round)=>({format:game.format??'swiss',difficulty:game.difficulty,trial:0,round,game});
  const invalid=older(fresh.active);own(invalid).name='Renamed';
  const probe={identity:{rulesVersion:OLD,catalogueRelease:current.catalogueRelease},trials:1,
    saves:[where(older(fresh.draft),null),where(older(fresh.start),0),where(older(fresh.active),5),where(invalid,5)]};
  const before=structuredClone(probe),result=checkProbe(probe);
  assert.deepEqual(result.rows.map(r=>r.reason),['carried','carried','carried','invalid']);
  assert.deepEqual(result.groups['round 5'],{total:2,carried:1,invalid:1,replay:0,current:0});
  assert.deepEqual(result.to,current);assert.deepEqual(probe,before);
  const same=checkProbe({...probe,identity:current,saves:[where(fresh.draft,null)]});
  assert.deepEqual(same.rows.map(r=>r.reason),['current']);
});

test('carry-forward keeps the storage formats and replay identity recorded with the fixture',()=>{
  assert.equal(g.SAVE_VERSION,fixture.identity.saveVersion);assert.equal(HISTORY_VERSION,fixture.identity.historyVersion);
  assert.equal(RANKED_VERSION,fixture.identity.rankedVersion);
  // Tournaments registered under the captured policy stay valid after a policy bump.
  assert.ok(validOpponentPolicy(fixture.identity.opponentPolicy));
});
