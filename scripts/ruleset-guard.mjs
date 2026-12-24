// Replay-identity guard: fixed seeded outcomes tied to the rules identity that
// ranked replay and saves use. Read-only unless run with --write.
//
//   node scripts/ruleset-guard.mjs            compare with the fixture
//   node scripts/ruleset-guard.mjs --write    record a changed identity
//
// Outcome changes need a changed identity: a ruleset constant, opponent policy,
// ranked replay version or catalogue release. --write refuses to replace the
// observations of an unchanged identity, and keeps every replaced identity, with
// its ranked transcripts, under `retired`.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {configureCatalogue,initialState,quickSim,rotateReserve,CATALOGUE,RULES_VERSION,SAVE_VERSION} from '../dist/engine.js';
import {rankedState,rankedAction,completeRankedDraft,finishRankedRun,replayRankedRun} from '../dist/ranked-run.js';
import {RANKED_VERSION} from '../dist/ranked-protocol.js';
import {DIFFICULTIES,OPPONENT_POLICY} from '../dist/tournament-difficulties.js';
import {FORMATS} from '../dist/tournament-formats.js';
import {snapshotRun,HISTORY_VERSION} from '../dist/run-history.js';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';

export const FIXTURE_URL=new URL('../tests/fixtures/ruleset-guard.json',import.meta.url);
export const COMPLETED_AT='2026-12-24T00:00:00.000Z';
// One Quick Sim seed and one ranked seed per difficulty and format.
export const GUARD_FIELDS=DIFFICULTIES.flatMap(difficulty=>FORMATS.map(format=>({difficulty,format:format.id})));
export const quickSimSeed=index=>(0x11000001+index*7919)>>>0;
export const rankedSeed=index=>(0x52414e4b+index*104729)>>>0;
export const rankedTicketId=index=>`00000000-0000-4000-8000-${String(index+1).padStart(12,'0')}`;

// Machine rounding of Math powers can differ between supported V8 versions.
// Normalize non-integers to 12 significant digits, as the characterization tests do.
const normalize=value=>JSON.parse(JSON.stringify(value,(_key,item)=>
  typeof item==='number'&&!Number.isInteger(item)?Number(item.toPrecision(12)):item));
export const digest=value=>createHash('sha256').update(JSON.stringify(normalize(value))).digest('hex');

// Outcomes may change only with this identity. The formats are compatibility markers.
export const replayIdentity=()=>({catalogueRelease:CATALOGUE.release,rulesVersion:RULES_VERSION,
  opponentPolicy:OPPONENT_POLICY,rankedVersion:RANKED_VERSION});
export const storageFormats=()=>({saveVersion:SAVE_VERSION,historyVersion:HISTORY_VERSION});
export const sameIdentity=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const rankedTicket=(field,index,identity=replayIdentity())=>({version:identity.rankedVersion,id:rankedTicketId(index),
  seed:rankedSeed(index),difficulty:field.difficulty,format:field.format,catalogueRelease:identity.catalogueRelease,
  rulesVersion:identity.rulesVersion,opponentPolicy:identity.opponentPolicy});

export async function loadCatalogue(){
  const db=openDatabase(':memory:');
  try{configureCatalogue(await readCatalogue(db));}finally{db.close();}
}
const teamSummary=game=>{
  const run=snapshotRun(game,COMPLETED_AT);
  return {summary:run.summary,rank:run.rank,squad:run.squad.map(p=>p.id),reportDigest:digest({...run,id:undefined})};
};
export function captureQuickSim(field,index){
  const game=quickSim({...initialState(),difficulty:field.difficulty,...(field.format==='swiss'?{}:{format:field.format})},quickSimSeed(index));
  return {...field,seed:quickSimSeed(index),...teamSummary(game),
    traits:game.squad.map(id=>game.traits[id]),profiles:game.squad.map(id=>game.profiles[id]),
    tournamentDigest:digest(game.tournament)};
}
// A short manual transcript: Quick Draft picks, one reordered first round with a
// reserve change, then the shared planner. It exercises every ranked action type
// except rerolls and draft swaps, which the existing ranked tests cover.
export function captureRanked(field,index){
  const ticket=rankedTicket(field,index);
  let game=rankedAction(completeRankedDraft(rankedState(ticket)),{type:'start'});
  const rotated=rotateReserve(game.tournament,index%4).squad;
  game=rankedAction(game,{type:'play',lineup:[rotated[3],rotated[0],rotated[2],rotated[1],rotated[4]]});
  game=finishRankedRun(game);
  return {...field,ticket,actions:game.ranked.actions,...teamSummary(game)};
}
export function replayTranscript(entry){
  return teamSummary(replayRankedRun(entry.ticket,entry.actions));
}
export async function captureGuard(){
  await loadCatalogue();
  return {identity:replayIdentity(),formats:storageFormats(),
    quickSims:GUARD_FIELDS.map(captureQuickSim),ranked:GUARD_FIELDS.map(captureRanked)};
}
export const readFixture=()=>JSON.parse(readFileSync(FIXTURE_URL));
const observations=entry=>digest({quickSims:entry.quickSims,ranked:entry.ranked});

// Returns the fixture to write, or throws when the identity has not changed.
export function nextFixture(previous,current){
  if(!previous)return {note:'Generated by scripts/ruleset-guard.mjs --write. Do not edit by hand.',current,retired:[]};
  if(sameIdentity(previous.current.identity,current.identity)){
    if(observations(previous.current)!==observations(current))
      throw new Error('Seeded outcomes changed but the replay identity did not. Bump the affected ruleset, '+
        'opponent policy or ranked replay version (see docs/release-pass-plan.md), or restore the previous outcomes.');
    return {...previous,current:{...previous.current,formats:current.formats}};
  }
  const retired=[...previous.retired.filter(entry=>![previous.current.identity,current.identity].some(identity=>sameIdentity(entry.identity,identity))),
    {identity:previous.current.identity,formats:previous.current.formats,ranked:previous.current.ranked}];
  return {...previous,current,retired};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const {values}=parseArgs({options:{write:{type:'boolean',default:false}}});
  const current=await captureGuard(),previous=existsSync(FIXTURE_URL)?readFixture():null;
  if(values.write){
    const next=nextFixture(previous,current);
    writeFileSync(FIXTURE_URL,`${JSON.stringify(next,null,1)}\n`);
    console.log(`Recorded ${JSON.stringify(current.identity)} with ${next.retired.length} retired identities.`);
  }else{
    const same=previous&&sameIdentity(previous.current.identity,current.identity)&&observations(previous.current)===observations(current)&&
      sameIdentity(previous.current.formats,current.formats);
    console.log(same?'Ruleset guard matches the fixture.':'Ruleset guard differs from the fixture. Run with --write after bumping the affected version.');
    process.exitCode=same?0:1;
  }
}
