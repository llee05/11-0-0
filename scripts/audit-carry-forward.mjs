// Measure how many active saves from an earlier identity would carry forward.
// Read-only: it never changes SAVE_UPGRADES, saves or fixtures.
//
//   node scripts/audit-carry-forward.mjs --capture probe.json.gz   (run in the earlier tree)
//   node scripts/audit-carry-forward.mjs --check probe.json.gz [--output result.json]
//
// --capture plays seeded draft and tournament saves in every field under the tree it
// runs in. --check, run in a candidate tree, treats the probe's identity as listed in
// SAVE_UPGRADES for both active phases and reports each save's carryForward reason:
// carried, invalid (no longer validates) or replay (played rounds would differ).
// docs/polish-pass-plan.md#save-compatibility says how the integration uses it.
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {initialState,random,drawOffer,selectPlayer,completeDraft,startTournament,simulateRound,applyRecommendedLineup,
  rotateReserve,validSave,CATALOGUE,RULES_VERSION} from '../dist/engine.js';
import {explainCarryForward} from '../dist/engine-save.js';
import {DIFFICULTIES,OPPONENT_POLICY} from '../dist/tournament-difficulties.js';
import {FORMATS} from '../dist/tournament-formats.js';
import {loadCatalogue} from './ruleset-guard.mjs';

export const PROBE_ROUNDS=[0,1,3,6,10];
const seed=(field,trial,salt)=>(0x43465744+Math.imul(field*64+trial,7919)+salt)>>>0;

// policy registers the tournaments under an earlier released opponent policy, so a
// newer tree can still reproduce the probe of the identity it replaced.
export function captureProbe(trials=2,policy=OPPONENT_POLICY){
  const saves=[];
  FORMATS.forEach(({id:format},f)=>DIFFICULTIES.forEach((difficulty,d)=>{
    const field=f*DIFFICULTIES.length+d;
    for(let trial=0;trial<trials;trial++){
      const base={...initialState(),teamName:`Probe ${field}-${trial}`,difficulty,...(format==='swiss'?{}:{format})};
      // Draft: three manual picks and an outstanding offer.
      let draft=base;const rng=random(seed(field,trial,1));
      for(const slot of [0,2,4]){draft=drawOffer(draft,rng);draft=selectPlayer(draft,draft.offer.players[slot%5],slot);}
      draft=drawOffer(draft,rng);
      saves.push({format,difficulty,trial,round:null,game:draft});
      const drafted=completeDraft(base,random(seed(field,trial,2)));
      let t=startTournament(drafted.squad,drafted.teamName,seed(field,trial,3),drafted.traits,drafted.profiles,format,difficulty,policy);
      for(const round of PROBE_ROUNDS){
        while(t.round<round)t=simulateRound(t.round%3===1?rotateReserve(t,t.round%4):applyRecommendedLineup(t));
        saves.push({format,difficulty,trial,round,game:{...drafted,phase:'tournament',tournament:t}});
      }
    }
  }));
  for(const s of saves)if(!validSave(s.game))throw Error(`Probe save ${s.format}/${s.difficulty}/${s.trial}/${s.round} is invalid.`);
  return {identity:{rulesVersion:RULES_VERSION,catalogueRelease:CATALOGUE.release},trials,saves};
}

export function checkProbe(probe){
  const upgrades=[{...probe.identity,phases:['draft','tournament']}];
  const rows=probe.saves.map(({game,...where})=>({...where,reason:explainCarryForward(game,upgrades).reason}));
  const groups={};
  for(const row of rows){
    const key=row.round===null?'draft':`round ${row.round}`;
    groups[key]??={total:0,carried:0,invalid:0,replay:0,current:0};
    groups[key].total++;groups[key][row.reason]=(groups[key][row.reason]??0)+1;
  }
  return {from:probe.identity,to:{rulesVersion:RULES_VERSION,catalogueRelease:CATALOGUE.release},groups,rows};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const {values}=parseArgs({options:{capture:{type:'string'},check:{type:'string'},trials:{type:'string',default:'2'},output:{type:'string'}}});
  await loadCatalogue();
  if(values.capture){
    const probe=captureProbe(Number(values.trials));
    writeFileSync(values.capture,gzipSync(JSON.stringify(probe),{level:9}));
    console.log(`Captured ${probe.saves.length} saves under ${JSON.stringify(probe.identity)}.`);
  }else if(values.check){
    const result=checkProbe(JSON.parse(gunzipSync(readFileSync(values.check))));
    console.log(`From ${JSON.stringify(result.from)}\nTo   ${JSON.stringify(result.to)}`);
    console.log('| Saves | Total | Carried | Invalid | Replay differs |\n| --- | ---: | ---: | ---: | ---: |');
    for(const [key,g] of Object.entries(result.groups))console.log(`| ${key} | ${g.total} | ${g.carried} | ${g.invalid} | ${g.replay} |`);
    if(result.groups.draft?.current)console.log('The probe identity equals this tree: nothing needs to carry forward.');
    if(values.output)writeFileSync(values.output,`${JSON.stringify(result,null,1)}\n`);
  }else throw Error('Pass --capture or --check.');
}
