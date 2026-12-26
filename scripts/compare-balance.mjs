// Compare seeded difficulty and draft-strategy audits with the recorded
// release-pass baseline. Reads audit JSON only; runs no simulation.
//
//   node scripts/compare-balance.mjs --record --difficulty d.json --drafts s.json --output baseline.json
//   node scripts/compare-balance.mjs --baseline reports/polish-pass-baseline-2026-12-25.json \
//     --difficulty d.json --drafts s.json [--main-difficulty main-d.json --main-drafts main-s.json] [--output comparison.json]
//
// Produce the inputs with the commands in docs/polish-pass-plan.md. Exit code 1
// means at least one FAIL; WARN rows need the follow-up the plan describes.
// --main-* take raw audit reports from another tree (normally main) on the same
// seeds and add informational PAIRED rows: the change tournament by tournament.
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {meanCI} from './audit-captaincy.mjs';

const mean=values=>values.reduce((a,b)=>a+b,0)/values.length;
const histogramMean=counts=>{const n=counts.reduce((a,b)=>a+b,0);return n?counts.reduce((sum,count,wins)=>sum+wins*count,0)/n:null;};
const fieldKey=row=>`${row.format}/${row.difficulty}`;
const interval=ci=>ci?.interval95??null;

// Acceptance ranges. The perfect-run bands are the published 12 December targets.
export const ACCEPTANCE={
  exceptionalPerfectRate:{normal:[0.05,0.10],master:[0.01,0.03],grandmaster:[0,0.005]},
  ordinaryMeanWinsDelta:{pass:0.35,warn:0.5},
  draftDepth:{lowerRatedShare:[0.06,0.35],bestPolicyPairedMP:0.05,worstFieldMean:-0.15,maxGainOverRating:0.6},
};

export function difficultyMetrics(report){
  return {identity:{rules:report.rules,catalogueRelease:report.catalogueRelease,opponentPolicy:report.opponentPolicy,
    pool:report.pool,runs:report.runs,overall:report.overall,offset:report.offset,exceptionalAssignmentsHash:report.exceptionalAssignmentsHash},
  fields:report.table.map(row=>({format:row.format,difficulty:row.difficulty,
    exceptional:{n:row.exceptional.n,perfect:row.exceptional.perfect,rate:row.exceptional.rate,interval95:row.exceptional.interval95,
      meanWins:histogramMean(row.exceptional.wins)},
    ordinary:{n:row.overall.n,perfect:row.overall.perfect,rate:row.overall.rate,meanWins:histogramMean(row.overall.wins)}}))};
}
export function draftMetrics(report){
  const picks=report.runs*5;
  return {identity:{rules:report.rules,catalogueRelease:report.release,runs:report.runs,offset:report.offset,assignmentsHash:report.assignmentsHash},
    picks,
    policies:Object.fromEntries(report.overall.map(p=>[p.policy,{lowerRated:p.lower,lowerRatedShare:p.lower/picks,
      differentFromProfile:p.differentFromProfile,differentSquads:p.differentSquads,pairedMP:{mean:p.pairedMP.mean,interval95:interval(p.pairedMP)}}])),
    fields:report.table.map(row=>({format:row.format,difficulty:row.difficulty,policy:row.policy,mp:row.mp,titles:row.titles,
      titleRate:row.titleRate,place:row.place,pairedMP:{mean:row.pairedMP.mean,interval95:interval(row.pairedMP)}}))};
}

const status=(pass,warn)=>pass?'PASS':warn?'WARN':'FAIL';
export function compareBalance(baseline,difficulty,drafts,acceptance=ACCEPTANCE){
  const rows=[];
  const base=new Map(baseline.difficulty.fields.map(row=>[fieldKey(row),row]));
  for(const row of difficulty.fields){
    const [low,high]=acceptance.exceptionalPerfectRate[row.difficulty],[iLow,iHigh]=row.exceptional.interval95;
    rows.push({check:`exceptional perfect-run rate ${fieldKey(row)}`,value:row.exceptional.rate,target:[low,high],
      baseline:base.get(fieldKey(row))?.exceptional.rate??null,
      // An interval that only overlaps the band needs a fresh --offset cohort (see the plan).
      status:status(row.exceptional.rate>=low&&row.exceptional.rate<=high,iHigh>=low&&iLow<=high)});
    const before=base.get(fieldKey(row))?.ordinary.meanWins,delta=before==null?null:row.ordinary.meanWins-before;
    rows.push({check:`ordinary Quick Draft mean wins ${fieldKey(row)}`,value:row.ordinary.meanWins,baseline:before??null,delta,
      target:`±${acceptance.ordinaryMeanWinsDelta.pass}`,status:delta==null?'FAIL':status(Math.abs(delta)<=acceptance.ordinaryMeanWinsDelta.pass,
        Math.abs(delta)<=acceptance.ordinaryMeanWinsDelta.warn)});
  }
  if(drafts){
    const d=acceptance.draftDepth,aware=Object.entries(drafts.policies).filter(([policy])=>policy!=='rating');
    const [best,bestStats]=aware.reduce((a,b)=>b[1].pairedMP.mean>a[1].pairedMP.mean?b:a);
    const profile=drafts.policies.profile;
    rows.push({check:'profile picks below the highest eligible rating',value:profile.lowerRatedShare,
      baseline:baseline.drafts?.policies.profile.lowerRatedShare??null,target:d.lowerRatedShare,
      status:status(profile.lowerRatedShare>=d.lowerRatedShare[0]&&profile.lowerRatedShare<=d.lowerRatedShare[1],false)});
    rows.push({check:`best mechanics-aware policy (${best}) paired MP over rating, six-field mean`,value:bestStats.pairedMP.mean,
      interval95:bestStats.pairedMP.interval95,baseline:baseline.drafts?.policies[best]?.pairedMP.mean??null,target:`>= ${d.bestPolicyPairedMP}, interval above 0`,
      status:status(bestStats.pairedMP.mean>=d.bestPolicyPairedMP&&bestStats.pairedMP.interval95?.[0]>0,false)});
    const fields=drafts.fields.filter(row=>row.policy===best),worst=fields.reduce((a,b)=>b.pairedMP.mean<a.pairedMP.mean?b:a);
    rows.push({check:`worst field for ${best} paired MP over rating (${fieldKey(worst)})`,value:worst.pairedMP.mean,
      target:`>= ${d.worstFieldMean}`,status:status(worst.pairedMP.mean>=d.worstFieldMean,false)});
    rows.push({check:`rating still matters: ${best} gain over rating`,value:bestStats.pairedMP.mean,target:`<= ${d.maxGainOverRating}`,
      status:status(bestStats.pairedMP.mean<=d.maxGainOverRating,true)});
  }
  return {rows,fail:rows.some(row=>row.status==='FAIL'),warn:rows.some(row=>row.status==='WARN')};
}
// Paired comparisons with another tree's raw reports on identical seeds. Changes
// are candidate minus main for the same tournament seed (difficulty) or the same
// draft and tournament seeds (draft policies). They carry no PASS/FAIL status.
const sameSeeds=(a,b,keys)=>keys.every(key=>a[key]===b[key]);
export function pairedDifficulty(main,candidate){
  if(!Array.isArray(main.trials)||!Array.isArray(candidate.trials))
    throw Error('Paired difficulty needs per-tournament trials: rerun audit-difficulties.mjs from the polish-pass foundation or later.');
  if(!sameSeeds(main,candidate,['pool','runs','overall','offset']))throw Error('Paired difficulty reports must use the same pool, runs, overall and offset.');
  const key=r=>`${r.format}/${r.difficulty}/${r.cohort}/${r.seed}`,before=new Map(main.trials.map(r=>[key(r),r]));
  const groups=new Map();
  for(const after of candidate.trials){
    const prior=before.get(key(after));
    if(!prior)throw Error(`Missing main tournament ${key(after)}.`);
    const group=`${after.format}/${after.difficulty}/${after.cohort}`;
    if(!groups.has(group))groups.set(group,{format:after.format,difficulty:after.difficulty,cohort:after.cohort,pairs:[]});
    groups.get(group).pairs.push([prior,after]);
  }
  return {sameExceptionalSquads:main.exceptionalAssignmentsHash===candidate.exceptionalAssignmentsHash,
    fields:[...groups.values()].map(({pairs,...field})=>({...field,n:pairs.length,
      sameSquads:pairs.filter(([a,b])=>a.index===b.index).length,
      perfect:{main:pairs.filter(([a])=>a.w===11).length,candidate:pairs.filter(([,b])=>b.w===11).length,
        gained:pairs.filter(([a,b])=>a.w!==11&&b.w===11).length,lost:pairs.filter(([a,b])=>a.w===11&&b.w!==11).length},
      wins:meanCI(pairs.map(([a,b])=>b.w-a.w)),mp:meanCI(pairs.map(([a,b])=>b.mp-a.mp)),
      unchanged:pairs.filter(([a,b])=>a.w===b.w&&a.d===b.d&&a.l===b.l&&a.mp===b.mp&&a.bp===b.bp).length}))};
}
export function pairedDrafts(main,candidate){
  if(!sameSeeds(main,candidate,['runs','offset']))throw Error('Paired draft reports must use the same runs and offset.');
  if(JSON.stringify(main.fields)!==JSON.stringify(candidate.fields))throw Error('Paired draft reports must cover the same fields.');
  main.trials.forEach((t,i)=>{if(t.draftSeed!==candidate.trials[i].draftSeed||t.seed!==candidate.trials[i].seed)throw Error('Draft seeds differ.');});
  const policies=candidate.overall.map(p=>p.policy).filter(policy=>main.overall.some(p=>p.policy===policy));
  const change=(t,i,policy,f)=>t.results[f][policy].mp-main.trials[i].results[f][policy].mp;
  return {policies:Object.fromEntries(policies.map(policy=>[policy,{
    pairedMP:meanCI(candidate.trials.map((t,i)=>mean(t.results.map((_,f)=>change(t,i,policy,f))))),
    sameSquads:candidate.trials.filter((t,i)=>JSON.stringify(candidate.drafts[t.indices[policy]])===JSON.stringify(main.drafts[main.trials[i].indices[policy]])).length,
    fields:candidate.fields.map((field,f)=>({...field,pairedMP:meanCI(candidate.trials.map((t,i)=>change(t,i,policy,f)))}))}]))};
}
export function pairedRows(difficulty,drafts){
  const rows=[];
  for(const row of difficulty?.fields??[])rows.push({check:`paired vs main ${row.format}/${row.difficulty} ${row.cohort}: wins per tournament`,
    value:row.wins.mean,interval95:row.wins.interval95,baseline:null,
    target:`11-0-0 ${row.perfect.main} -> ${row.perfect.candidate} (+${row.perfect.gained}/-${row.perfect.lost}); ${row.unchanged}/${row.n} unchanged`,status:'PAIRED'});
  for(const [policy,stats] of Object.entries(drafts?.policies??{}))rows.push({check:`paired vs main ${policy} draft: MP per tournament, six-field mean`,
    value:stats.pairedMP.mean,interval95:stats.pairedMP.interval95,baseline:null,target:`${stats.sameSquads} identical squads`,status:'PAIRED'});
  return rows;
}
const format=value=>typeof value==='number'?Number(value.toFixed(4)):Array.isArray(value)?`[${value.map(format).join(', ')}]`:value??'';
export const comparisonTable=({rows})=>['| Check | Value | Baseline | Target | Status |','| --- | ---: | ---: | --- | --- |',
  ...rows.map(row=>`| ${row.check} | ${format(row.value)}${row.interval95?` ${format(row.interval95)}`:''} | ${format(row.baseline)} | ${format(row.target)} | ${row.status} |`)].join('\n');

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const {values}=parseArgs({options:{record:{type:'boolean',default:false},baseline:{type:'string'},difficulty:{type:'string'},
    drafts:{type:'string'},'main-difficulty':{type:'string'},'main-drafts':{type:'string'},output:{type:'string'}}});
  if(!values.difficulty)throw Error('Pass --difficulty with an audit-difficulties.mjs report.');
  const read=path=>JSON.parse(readFileSync(path));
  const difficulty=difficultyMetrics(read(values.difficulty)),drafts=values.drafts?draftMetrics(read(values.drafts)):null;
  if(values.record){
    const json=`${JSON.stringify({acceptance:ACCEPTANCE,difficulty,drafts},null,1)}\n`;
    if(values.output)writeFileSync(values.output,json);else process.stdout.write(json);
  }else{
    if(!values.baseline)throw Error('Pass --baseline or --record.');
    const baseline=read(values.baseline),result=compareBalance(baseline,difficulty,drafts,baseline.acceptance??ACCEPTANCE);
    const paired={difficulty:values['main-difficulty']?pairedDifficulty(read(values['main-difficulty']),read(values.difficulty)):null,
      drafts:values['main-drafts']&&values.drafts?pairedDrafts(read(values['main-drafts']),read(values.drafts)):null};
    console.log(comparisonTable({rows:[...result.rows,...pairedRows(paired.difficulty,paired.drafts)]}));
    if(values.output)writeFileSync(values.output,`${JSON.stringify({difficulty,drafts,...result,paired},null,1)}\n`);
    process.exitCode=result.fail?1:0;
  }
}
