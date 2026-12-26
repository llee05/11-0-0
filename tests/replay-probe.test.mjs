// Output-preserving replay work must leave every probe save and every input
// tournament unchanged. The probe is scripts/audit-carry-forward.mjs's capture:
// 72 saves across both formats and all difficulties, with drafts and tournaments
// at rounds 0, 1, 3, 6 and 10 reached through recommendations and rotations.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {loadCatalogue} from '../scripts/ruleset-guard.mjs';
import {captureProbe} from '../scripts/audit-carry-forward.mjs';
import {CATALOGUE,RULES_VERSION,previewRound,previewTeams,recommendedLineup,applyRecommendedLineup,
  simulateRound,rotateReserve,setBoardOrder} from '../dist/engine.js';
import {replayTournament} from '../dist/engine-tournament.js';
import {clearPlanningCaches,HISTORICAL_OPPONENTS,playerById} from '../dist/engine-catalogue.js';
import {selectHistorical,rankRosters,PREVIOUS_OPPONENT_POLICY,OPPONENT_POLICY} from '../dist/tournament-difficulties.js';
import {random} from '../dist/engine-random.js';
import {portableDigest,V8_LINE} from './machine-roundoff.mjs';

await loadCatalogue();
// Recorded from the 68dd9db identity (the polish-pass before evidence keeps the
// same probe as probe-68dd9db.json.gz). Tournaments registered under its opponent
// policy keep that policy's rules after a policy bump, so the probe captured under
// it must still equal the recording while the rules and catalogue are unchanged.
// V8 lines round some stored probabilities differently in the last bit, so 68dd9db
// was recorded on each supported line (Node 22: V8 12.4; Node 26: V8 14.6) for a
// bit-exact check, plus a digest every engine shares (tests/machine-roundoff.mjs).
const RECORDED={rulesVersion:'career-traits-7/squad-profiles-4/olympiad-9/competitive-draft-2/era-balanced-1',
  catalogueRelease:'92effab596514e112d7e27b169b0e3b18d99d8aa22d6baca08cc2c78182f97be',opponentPolicy:'historical-fields-2',
  digests:{'12.4':'dd5e51668acf894e05e22e2e6b18c201666bce588525a71b9517304c10c168f5',
    '14.6':'10bbcc40cf47438a73206dca794dc1731f891e7dd53005c003347cb82c987700'},
  portableDigest:'d072bdb9b73d1f3f8763d0126a622eafa145c491907d89721427a0c80a06f80d'};
const recorded=RULES_VERSION===RECORDED.rulesVersion&&CATALOGUE.release===RECORDED.catalogueRelease;
clearPlanningCaches();
const registered=captureProbe(2,RECORDED.opponentPolicy);
const probe=OPPONENT_POLICY===RECORDED.opponentPolicy?registered:captureProbe(2);
const tournamentsOf=saves=>saves.filter(save=>save.game.tournament);
const tournaments=tournamentsOf(probe.saves);
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

const unrecorded='The rules or catalogue changed; the recorded probe digest belongs to 68dd9db.';
test('the probe saves equal the recorded 68dd9db probe',{skip:recorded?false:unrecorded},()=>{
  assert.equal(registered.saves.length,72);
  assert.equal(portableDigest(registered.saves),RECORDED.portableDigest);
});

test('the probe saves equal the 68dd9db probe recorded on this V8 line, bit for bit',
  {skip:!recorded?unrecorded:!Object.hasOwn(RECORDED.digests,V8_LINE)&&`No 68dd9db recording for V8 ${V8_LINE}.`},()=>{
    assert.equal(digest(registered.saves),RECORDED.digests[V8_LINE]);
  });

test('replayTournament reproduces every probe tournament exactly, cold or warm',()=>{
  const sets=new Set([registered,probe]);
  for(const set of sets){
    const games=tournamentsOf(set.saves);
    assert.equal(games.length,60);
    for(const warm of [false,true])for(const {format,difficulty,trial,round,game} of games){
      if(!warm)clearPlanningCaches();
      assert.equal(JSON.stringify(replayTournament(game.tournament)),JSON.stringify(game.tournament),
        `${game.tournament.opponentPolicy} ${format} ${difficulty} trial ${trial} round ${round}${warm?' (warm caches)':''}`);
    }
  }
});

const deepFreeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.freeze(value);Object.values(value).forEach(deepFreeze);}
  return value;
};
test('engine copies share only state that no engine path writes',()=>{
  // Frozen inputs make any write to a shared object throw in these strict modules.
  for(const {game} of tournaments.filter(save=>save.round===3||save.round===6)){
    const plain=structuredClone(game.tournament),frozen=deepFreeze(structuredClone(game.tournament));
    const steps=t=>{
      const rotated=rotateReserve(t,1),ordered=setBoardOrder(rotated,[...rotated.squad.slice(0,4)].reverse());
      const played=simulateRound(ordered),advised=applyRecommendedLineup(deepFreeze(played));
      return [previewRound(t),previewTeams(t),recommendedLineup(t),rotated,ordered,played,advised,
        simulateRound(deepFreeze(advised)),replayTournament(t)];
    };
    assert.equal(JSON.stringify(steps(frozen)),JSON.stringify(steps(plain)));
    assert.equal(JSON.stringify(frozen),JSON.stringify(game.tournament));
  }
});

// The strength-weighted draw as it was before candidates were filtered
// incrementally, kept verbatim as the exact reference for the released policies.
function referenceSelection(pool, lookup, count, seed, policy) {
  const total = (team) => team.players.slice(0,4).reduce((sum,id)=>sum+lookup(id).rating,0);
  const usedCodes=new Map(),usedPeople=new Set(),chosen=[];
  const available=()=>pool.filter(team=>!usedCodes.has(team.code)&&team.players.every(id=>!usedPeople.has(lookup(id).personId)));
  const take=team=>{chosen.push(team);usedCodes.set(team.code,(usedCodes.get(team.code)??0)+1);for(const id of team.players)usedPeople.add(lookup(id).personId);};
  const rng=random(seed^0x4649454c), early=policy==='historical-fields-2'&&count===11, weightScale=early?22:20;
  for(let i=0;i<count;i++) {
    const candidates=available();
    if(!candidates.length)break;
    const weights=candidates.map(team=>2**((total(team)/4-2600)/weightScale));
    let ticket=rng()*weights.reduce((sum,w)=>sum+w,0),chosenTeam=candidates.at(-1);
    for(let j=0;j<candidates.length;j++){ticket-=weights[j];if(ticket<0){chosenTeam=candidates[j];break;}}
    take(chosenTeam);
  }
  return rankRosters(chosen,lookup);
}
test('Normal fields equal the reference draw for both released opponent policies',()=>{
  for(const policy of [PREVIOUS_OPPONENT_POLICY,'historical-fields-2'])for(const count of [49,11])for(let i=0;i<3;i++){
    const seed=(0x544f5552+i*1009)>>>0;
    assert.deepEqual(selectHistorical(HISTORICAL_OPPONENTS,playerById,count,seed,'normal',policy),
      referenceSelection(HISTORICAL_OPPONENTS,playerById,count,seed,policy),`${policy} ${count} teams, seed ${seed}`);
  }
});
