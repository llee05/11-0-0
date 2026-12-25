// Capture browser saves and reports under the current replay identity, as
// independent oracles for later rules or catalogue changes. Read-only unless
// run with --write; later identities must keep the recorded bytes unchanged.
//
//   node scripts/capture-save-fixtures.mjs --write
//
// The recorded fixture (tests/fixtures/release-pass-saves.json.gz) was captured
// at fm/el-01-coordinator 0a6038d, before the release-pass catalogue and rules
// changes. tests/save-compatibility.test.mjs explains how each entry is used.
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {parseArgs} from 'node:util';
import {initialState,quickSim,random,drawOffer,selectPlayer,completeDraft,startTournament,simulateRound,
  applyRecommendedLineup,rotateReserve,validSave,CATALOGUE,RULES_VERSION,SAVE_VERSION} from '../dist/engine.js';
import {rankedState,rankedAction,completeRankedDraft} from '../dist/ranked-run.js';
import {RANKED_VERSION} from '../dist/ranked-protocol.js';
import {OPPONENT_POLICY} from '../dist/tournament-difficulties.js';
import {snapshotRun,keepBestRuns,serializeRunHistory,HISTORY_VERSION} from '../dist/run-history.js';
import {careerRecord,addCareerRecord,emptyCareer} from '../dist/career.js';
import {serializeBackup} from '../dist/portable-save.js';
import {loadCatalogue,quickSimSeed,rankedSeed} from './ruleset-guard.mjs';

export const FIXTURE_URL=new URL('../tests/fixtures/release-pass-saves.json.gz',import.meta.url);
const COMPLETED_AT='2026-12-24T12:00:00.000Z',EXPORTED_AT='2026-12-24T12:30:00.000Z';

export async function captureSaves(){
  await loadCatalogue();
  // Draft: two manual picks in slots 0 and 3, one reroll used and an outstanding offer.
  let draft={...initialState(),teamName:'Fixture Draft',difficulty:'master'};
  const rng=random(quickSimSeed(0));
  draft=drawOffer(draft,rng);draft=selectPlayer(draft,draft.offer.players[0],0);
  draft=drawOffer(draft,rng);draft={...drawOffer(draft,rng),rerolls:draft.rerolls-1};
  draft=selectPlayer(draft,draft.offer.players[1],3);draft=drawOffer(draft,rng);
  // Active: the same draft completed, then five rounds with the shared planner and one rotation.
  const drafted=completeDraft(draft,random(quickSimSeed(1)));
  let t=startTournament(drafted.squad,drafted.teamName,quickSimSeed(2),drafted.traits,drafted.profiles,'swiss','master');
  t=simulateRound(rotateReserve(t,1));
  while(t.round<5)t=simulateRound(applyRecommendedLineup(t));
  const active={...drafted,phase:'tournament',tournament:t};
  // Completed: a Normal Swiss Quick Sim and a Grandmaster round robin Quick Sim.
  const completed=quickSim({...initialState(),teamName:'Fixture Swiss',difficulty:'normal'},quickSimSeed(3));
  const completedRoundRobin=quickSim({...initialState(),teamName:'Fixture Round Robin',difficulty:'grandmaster',format:'round-robin'},quickSimSeed(4));
  // Ranked: a Grandmaster Swiss ticket after three played rounds.
  const ticket={version:RANKED_VERSION,id:'00000000-0000-4000-8000-0000000000f4',seed:rankedSeed(5),difficulty:'grandmaster',format:'swiss',
    catalogueRelease:CATALOGUE.release,rulesVersion:RULES_VERSION,opponentPolicy:OPPONENT_POLICY};
  let ranked=rankedAction(completeRankedDraft(rankedState(ticket,'expert','Fixture Ranked')),{type:'start'});
  for(let round=0;round<3;round++)ranked=rankedAction(ranked,{type:'play',lineup:applyRecommendedLineup(ranked.tournament).squad});
  for(const [name,game] of Object.entries({draft,active,completed,completedRoundRobin,ranked}))
    if(!validSave(game))throw new Error(`Captured ${name} save is invalid.`);
  // Only the round robin result is in Best runs, so the Swiss save tests recovery.
  const recorded=snapshotRun(completedRoundRobin,COMPLETED_AT),swiss=snapshotRun(completed,COMPLETED_AT);
  const runs=keepBestRuns([],recorded),career=addCareerRecord(emptyCareer(),careerRecord(recorded));
  return {
    identity:{catalogueRelease:CATALOGUE.release,rulesVersion:RULES_VERSION,opponentPolicy:OPPONENT_POLICY,
      rankedVersion:RANKED_VERSION,saveVersion:SAVE_VERSION,historyVersion:HISTORY_VERSION},
    saves:Object.fromEntries(Object.entries({draft,active,completed,completedRoundRobin,ranked}).map(([k,v])=>[k,JSON.stringify(v)])),
    completedRunId:swiss.id,completedAt:COMPLETED_AT,
    history:serializeRunHistory(runs),career:JSON.stringify(career),
    backup:serializeBackup(active,runs,EXPORTED_AT,career),
  };
}

if(import.meta.url===`file://${process.argv[1]}`){
  const {values}=parseArgs({options:{write:{type:'boolean',default:false}}});
  const raw=Buffer.from(JSON.stringify(await captureSaves()));
  const hash=createHash('sha256').update(raw).digest('hex');
  if(values.write)writeFileSync(FIXTURE_URL,gzipSync(raw,{level:9}));
  console.log(`${values.write?'Wrote':'Captured'} ${raw.length} bytes, SHA256 ${hash}`);
}
