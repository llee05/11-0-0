// Capture active browser saves under the current replay identity, as the oracle
// for save carry-forward after a later rules or catalogue change. Read-only unless
// run with --write; later identities must keep the recorded bytes unchanged.
//
//   node scripts/capture-active-saves.mjs --write
//
// The recorded fixture (tests/fixtures/polish-pass-saves.json.gz) was captured at
// the polish-pass coordinator branch, whose identity equals main 68dd9db.
// tests/save-carry-forward.test.mjs explains how each entry is used.
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {initialState,quickSim,random,drawOffer,selectPlayer,completeDraft,startTournament,simulateRound,
  applyRecommendedLineup,rotateReserve,setBoardOrder,validSave,CATALOGUE,RULES_VERSION,SAVE_VERSION} from '../dist/engine.js';
import {rankedState,rankedAction,completeRankedDraft} from '../dist/ranked-run.js';
import {RANKED_VERSION} from '../dist/ranked-protocol.js';
import {OPPONENT_POLICY} from '../dist/tournament-difficulties.js';
import {HISTORY_VERSION} from '../dist/run-history.js';
import {loadCatalogue} from './ruleset-guard.mjs';

export const FIXTURE_URL=new URL('../tests/fixtures/polish-pass-saves.json.gz',import.meta.url);
const seed=index=>(0x504f4c53+index*7919)>>>0;

// Play to `round` with a manual reorder and reserve change first, then the planner.
function play(game,round){
  let t=startTournament(game.squad,game.teamName,seed(10+round),game.traits,game.profiles,game.format??'swiss',game.difficulty);
  if(round>0){
    t=simulateRound(rotateReserve(t,round%4));
    t=setBoardOrder(t,[t.squad[1],t.squad[0],t.squad[3],t.squad[2]]);
  }
  while(t.round<round)t=simulateRound(applyRecommendedLineup(t));
  // The lineup set for the next round is part of the save too.
  t=rotateReserve(t,(round+1)%4);
  t=setBoardOrder(t,[t.squad[2],t.squad[0],t.squad[1],t.squad[3]]);
  return {...game,phase:'tournament',tournament:t};
}
const drafted=(index,fields)=>completeDraft({...initialState(),...fields},random(seed(index)));

export async function captureSaves(){
  await loadCatalogue();
  // Draft: two manual picks in slots 1 and 4, one reroll used and an outstanding offer.
  let draft={...initialState(),teamName:'Carry Draft',difficulty:'master'};
  const rng=random(seed(0));
  draft=drawOffer(draft,rng);draft=selectPlayer(draft,draft.offer.players[0],1);
  draft=drawOffer(draft,rng);draft={...drawOffer(draft,rng),rerolls:draft.rerolls-1};
  draft=selectPlayer(draft,draft.offer.players[1],4);draft=drawOffer(draft,rng);
  // A complete squad that has not started its tournament.
  const draftComplete=drafted(1,{teamName:'Carry Squad',difficulty:'grandmaster',format:'round-robin'});
  const saves={
    draft,draftComplete,
    start:play(drafted(2,{teamName:'Carry Start',difficulty:'normal'}),0),
    active:play(drafted(3,{teamName:'Carry Swiss',difficulty:'master'}),5),
    activeRoundRobin:play(drafted(4,{teamName:'Carry Round Robin',difficulty:'grandmaster',format:'round-robin'}),6),
    late:play(drafted(5,{teamName:'Carry Late',difficulty:'grandmaster'}),10),
    completed:quickSim({...initialState(),teamName:'Carry Complete',difficulty:'normal'},seed(6)),
  };
  const ticket={version:RANKED_VERSION,id:'00000000-0000-4000-8000-0000000000c7',seed:seed(7),difficulty:'master',format:'swiss',
    catalogueRelease:CATALOGUE.release,rulesVersion:RULES_VERSION,opponentPolicy:OPPONENT_POLICY};
  let ranked=rankedAction(completeRankedDraft(rankedState(ticket,'classic','Carry Ranked')),{type:'start'});
  for(let round=0;round<3;round++)ranked=rankedAction(ranked,{type:'play',lineup:applyRecommendedLineup(ranked.tournament).squad});
  saves.ranked=ranked;
  for(const [name,game] of Object.entries(saves))if(!validSave(game))throw new Error(`Captured ${name} save is invalid.`);
  return {
    identity:{catalogueRelease:CATALOGUE.release,rulesVersion:RULES_VERSION,opponentPolicy:OPPONENT_POLICY,
      rankedVersion:RANKED_VERSION,saveVersion:SAVE_VERSION,historyVersion:HISTORY_VERSION},
    saves:Object.fromEntries(Object.entries(saves).map(([k,v])=>[k,JSON.stringify(v)])),
  };
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const {values}=parseArgs({options:{write:{type:'boolean',default:false}}});
  const json=JSON.stringify(await captureSaves());
  console.log(`sha256 ${createHash('sha256').update(json).digest('hex')} (${json.length} bytes)`);
  if(values.write)writeFileSync(FIXTURE_URL,gzipSync(json,{level:9}));
}
