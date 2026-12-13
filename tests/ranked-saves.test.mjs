import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import {configureCatalogue,CATALOGUE,RULES_VERSION,validSave,restoreSave,sortBoards,rotateReserve} from '../dist/engine.js';
import {rankedState,rankedAction,completeRankedDraft,orderRankedDraft,finishRankedRun,replayRankedRun} from '../dist/ranked-run.js';
import {RANKED_VERSION} from '../dist/ranked-protocol.js';
import {OPPONENT_POLICY} from '../dist/tournament-difficulties.js';
import {parseBackup,serializeBackup} from '../dist/portable-save.js';
import {snapshotRun} from '../dist/run-history.js';
import {configureLeaderboard} from '../scripts/site-config.mjs';
const db=openDatabase(':memory:');configureCatalogue(await readCatalogue(db));db.close();
const ticket={version:RANKED_VERSION,id:'12345678-1234-4000-8000-123456789012',seed:7741,difficulty:'master',format:'swiss',catalogueRelease:CATALOGUE.release,rulesVersion:RULES_VERSION,opponentPolicy:OPPONENT_POLICY};
test('ranked offers and assignments survive reload, rerolls and manual draft slots',()=>{
  let state=rankedAction(rankedState(ticket),{type:'draw'});
  state=rankedAction(state,{type:'reroll'});assert.equal(state.rerolls,1);
  const restored=restoreSave(JSON.parse(JSON.stringify(state)));assert.deepEqual(restored,state);
  const id=state.offer.players[2];state=rankedAction(state,{type:'pick',id,slot:4});
  const expected=rankedAction(state,{type:'draw'}),reloaded=rankedAction(restoreSave(JSON.parse(JSON.stringify(state))),{type:'draw'});
  assert.deepEqual(reloaded.offer,expected.offer);assert.deepEqual(reloaded.traits,expected.traits);
  const completed=completeRankedDraft(state),ordered=orderRankedDraft(completed,sortBoards(completed.squad));
  assert.equal(validSave(ordered),true);assert.equal(orderRankedDraft(ordered,ordered.squad),ordered);
});
test('ranked lineup changes, complete reports and portable backups preserve the decision trace',()=>{
  let state=rankedAction(completeRankedDraft(rankedState(ticket)),{type:'start'});
  const lineup=rotateReserve(state.tournament,0).squad;
  state={...state,tournament:rotateReserve(state.tournament,0)};
  assert.equal(validSave(state),true);state=rankedAction(state,{type:'play',lineup});
  const restored=restoreSave(JSON.parse(JSON.stringify(state)));assert.deepEqual(restored,state);
  const result=finishRankedRun(restored),replay=replayRankedRun(ticket,result.ranked.actions);
  assert.deepEqual(result,replay);assert.equal(validSave(result),true);
  const run=snapshotRun(result),backup=parseBackup(serializeBackup(result,[run]));
  assert.deepEqual(backup.game,result);assert.deepEqual(backup.runs,[run]);
  for(const change of [r=>r.version++,r=>r.seed++,r=>r.actions.push(null),r=>r.actions[0].seed=0,r=>r.opponentPolicy='retired',r=>r.actions[0]={type:'play',lineup:[]},r=>r.id='bad']){
    const broken=structuredClone(result);change(broken.ranked);assert.equal(validSave(broken),false);
  }
});
test('ranked round robin uses the existing twelve-team, eleven-round rules',()=>{
  const result=finishRankedRun(rankedState({...ticket,format:'round-robin'}));
  assert.equal(result.tournament.teams.length,12);assert.equal(result.tournament.round,11);assert.equal(validSave(result),true);
  assert.deepEqual(replayRankedRun({...ticket,format:'round-robin'},result.ranked.actions),result);
});
test('configurable API HTML is shared with offline cohorts and defaults to disabled',()=>{
  const html='<meta name="leaderboard-api" content="">';
  assert.equal(configureLeaderboard(html,''),html);
  assert.equal(configureLeaderboard(html,'https://example.workers.dev/'),'<meta name="leaderboard-api" content="https://example.workers.dev">');
  for(const url of ['http://remote.example','https://api.example/path','https://api.example/?token=secret'])assert.throws(()=>configureLeaderboard(html,url));
  assert.throws(()=>configureLeaderboard('', 'https://api.example'));
});
