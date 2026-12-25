// Compare seeded difficulty and draft-strategy audits with the recorded
// release-pass baseline. Reads audit JSON only; runs no simulation.
//
//   node scripts/compare-balance.mjs --record --difficulty d.json --drafts s.json --output baseline.json
//   node scripts/compare-balance.mjs --baseline reports/release-pass-baseline-2026-12-24.json \
//     --difficulty d.json --drafts s.json [--output comparison.json]
//
// Produce the inputs with the commands in docs/release-pass-plan.md. Exit code 1
// means at least one FAIL; WARN rows need the follow-up the plan describes.
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';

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
const format=value=>typeof value==='number'?Number(value.toFixed(4)):Array.isArray(value)?`[${value.map(format).join(', ')}]`:value??'';
export const comparisonTable=({rows})=>['| Check | Value | Baseline | Target | Status |','| --- | ---: | ---: | --- | --- |',
  ...rows.map(row=>`| ${row.check} | ${format(row.value)}${row.interval95?` ${format(row.interval95)}`:''} | ${format(row.baseline)} | ${format(row.target)} | ${row.status} |`)].join('\n');

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const {values}=parseArgs({options:{record:{type:'boolean',default:false},baseline:{type:'string'},difficulty:{type:'string'},
    drafts:{type:'string'},output:{type:'string'}}});
  if(!values.difficulty)throw Error('Pass --difficulty with an audit-difficulties.mjs report.');
  const read=path=>JSON.parse(readFileSync(path));
  const difficulty=difficultyMetrics(read(values.difficulty)),drafts=values.drafts?draftMetrics(read(values.drafts)):null;
  if(values.record){
    const json=`${JSON.stringify({acceptance:ACCEPTANCE,difficulty,drafts},null,1)}\n`;
    if(values.output)writeFileSync(values.output,json);else process.stdout.write(json);
  }else{
    if(!values.baseline)throw Error('Pass --baseline or --record.');
    const baseline=read(values.baseline),result=compareBalance(baseline,difficulty,drafts,baseline.acceptance??ACCEPTANCE);
    console.log(comparisonTable(result));
    if(values.output)writeFileSync(values.output,`${JSON.stringify({difficulty,drafts,...result},null,1)}\n`);
    process.exitCode=result.fail?1:0;
  }
}
