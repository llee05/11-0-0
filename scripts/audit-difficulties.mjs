// Read-only seeded balance audit. No alternate match arithmetic or modifiers.
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {parseArgs} from 'node:util';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {snapshotModules} from './audit-modules.mjs';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import * as game from '../dist/engine.js';
import {DIFFICULTIES} from '../dist/tournament-difficulties.js';
import {FORMATS} from '../dist/tournament-formats.js';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
export function wilson(wins,n) {
  const z=1.959963984540054,p=wins/n,d=1+z*z/n,m=(p+z*z/(2*n))/d,h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;
  return [m-h,m+h];
}
export const draftStrength = (draft,engine=game) => draft.squad.reduce((sum,id)=>sum+engine.draftValue(engine.playerById(id),draft.traits[id],draft.profiles[id]),0)/5;
if(!isMainThread) {
  const engine=await import(workerData.engineURL);
  engine.configureCatalogue(workerData.catalogue);
  parentPort.on('message',task=>{
    try {
      const draft=workerData.drafts[task.index];
      const t=engine.quickSim({...draft,format:task.format,difficulty:task.difficulty},task.seed).tournament;
      const own=t.teams[0];parentPort.postMessage({...task,w:own.w,d:own.d,l:own.l,mp:own.mp,bp:own.bp});
    }catch(error){parentPort.postMessage({error:error.stack});}
  });
  parentPort.postMessage({ready:true});
} else if(process.argv[1]===fileURLToPath(import.meta.url)) {
  const {values:a}=parseArgs({options:{pool:{type:'string',default:'10000'},runs:{type:'string',default:'1000'},overall:{type:'string',default:'200'},workers:{type:'string',default:'4'},offset:{type:'string',default:'0'},formats:{type:'string',default:'swiss,round-robin'},difficulties:{type:'string',default:DIFFICULTIES.join(',')},output:{type:'string'}}});
  const pool=Number(a.pool),runs=Number(a.runs),overall=Number(a.overall),workers=Number(a.workers),offset=Number(a.offset);
  if(![pool,runs,overall,workers,offset].every(Number.isInteger)||pool<10||runs<1||runs>Math.floor(pool/10)||overall<1||overall>pool||workers<1||workers>16||offset<0)throw Error('Invalid audit sizes.');
  const formats=a.formats.split(','),difficulties=a.difficulties.split(',');
  if(!formats.length||new Set(formats).size!==formats.length||formats.some(f=>!FORMATS.some(v=>v.id===f))||!difficulties.length||new Set(difficulties).size!==difficulties.length||difficulties.some(d=>!DIFFICULTIES.includes(d)))throw Error('Invalid audit fields.');
  const db=openDatabase(':memory:');const catalogue=await readCatalogue(db);db.close();
  // Freeze the complete module graph before drafting or starting workers. A long
  // audit cannot silently mix revisions or hash source changed during the run.
  const {sources,hashes}=await snapshotModules(file=>readFileSync(new URL(`../dist/${file}`,import.meta.url),'utf8'));
  const directory=mkdtempSync(join(tmpdir(),'11-0-0-difficulties-'));
  writeFileSync(join(directory,'package.json'),' {"type":"module"}\n');
  for(const [file,source] of sources){mkdirSync(dirname(join(directory,file)),{recursive:true});writeFileSync(join(directory,file),source);}
  const engineURL=pathToFileURL(join(directory,'engine.js')).href,engine=await import(engineURL);
  const selection=await import(new URL('./tournament-difficulties.js',engineURL));
  const scriptHash=createHash('sha256').update(readFileSync(fileURLToPath(import.meta.url))).digest('hex');
  engine.configureCatalogue(catalogue);
  const drafts=Array.from({length:pool},(_,i)=>engine.completeDraft(engine.initialState(),engine.random((0x44524146+Math.imul(offset+i,997))>>>0)));
  const ranked=drafts.map((draft,index)=>({index,strength:draftStrength(draft,engine)})).sort((a,b)=>b.strength-a.strength||a.index-b.index);
  // Top decile by mean of all five existing draftValue estimates. Freeze this
  // cohort before any tournament outcomes. Seed order samples within that decile.
  const exceptional=ranked.slice(0,Math.floor(pool/10)).sort((a,b)=>a.index-b.index);
  const tasks=[];
  for(const format of formats)for(const difficulty of difficulties)for(const cohort of ['exceptional','overall']) {
    for(let i=0;i<(cohort==='exceptional'?runs:overall);i++)tasks.push({format,difficulty,cohort,index:cohort==='exceptional'?exceptional[i].index:i,seed:(0x544f5552+Math.imul(offset+i,1009))>>>0});
  }
  const results=[],threads=[];let next=0;
  try {
    await new Promise((resolve,reject)=>{
      for(let i=0;i<workers;i++) {
        const worker=new Worker(new URL(import.meta.url),{workerData:{catalogue,drafts,engineURL}});threads.push(worker);
        worker.on('error',reject);
        worker.on('exit',code=>{if(code&&results.length<tasks.length)reject(Error(`Worker exit ${code}`));});
        worker.on('message',row=>{
          if(row.error){reject(Error(row.error));return;}
          if(!row.ready){results.push(row);if(results.length%50===0)console.error(`${results.length}/${tasks.length} tournaments`);}
          if(results.length===tasks.length)resolve();else if(next<tasks.length)worker.postMessage(tasks[next++]);
        });
      }
    });
    const table=formats.flatMap(format=>difficulties.map(difficulty=>{
      const summarize=cohort=>{const rows=results.filter(r=>r.format===format&&r.difficulty===difficulty&&r.cohort===cohort),perfect=rows.filter(r=>r.w===11).length;return {n:rows.length,perfect,rate:perfect/rows.length,interval95:wilson(perfect,rows.length),wins:Array.from({length:12},(_,w)=>rows.filter(r=>r.w===w).length)};};
      return {format,difficulty,exceptional:summarize('exceptional'),overall:summarize('overall')};
    }));

    const taskKey=r=>`${r.format}/${r.difficulty}/${r.cohort}/${r.seed}`,byTask=new Map(results.map(r=>[taskKey(r),r]));
    const report={catalogueRelease:catalogue.metadata.release,rules:engine.RULES_VERSION,opponentPolicy:selection.OPPONENT_POLICY,nodeVersion:process.version,scriptHash,pool,runs,overall,offset,
      exceptionalDefinition:'Top 10% of seeded Quick Draft squads, ranked before simulation by the mean draftValue of all five assigned players; ties by draft index. No rerolls. First runs members in draft-seed order. All formats and difficulties use identical squads, profiles and tournament seeds. Overall uses the first overall ordinary draft indices.',
      draftSeed:'(0x44524146 + (offset + index) * 997) >>> 0',tournamentSeed:'(0x544f5552 + (offset + trial) * 1009) >>> 0',decileFloor:Math.min(...exceptional.map(r=>r.strength)),hashes,exceptionalIndices:exceptional.slice(0,runs).map(r=>r.index),exceptionalAssignmentsHash:createHash('sha256').update(JSON.stringify(exceptional.slice(0,runs).map(r=>drafts[r.index]))).digest('hex'),table,
      // Per-tournament results in task order, so another tree's report on the same
      // seeds can be compared tournament by tournament (compare-balance --main-*).
      trials:tasks.map(task=>{const r=byTask.get(taskKey(task));
        return {format:task.format,difficulty:task.difficulty,cohort:task.cohort,index:task.index,seed:task.seed,w:r.w,d:r.d,l:r.l,mp:r.mp,bp:r.bp};})};
    const json=JSON.stringify(report,null,2)+'\n';if(a.output)writeFileSync(a.output,json);else console.log(json);
  }finally{await Promise.all(threads.map(w=>w.terminate()));rmSync(directory,{recursive:true,force:true});}
}
