// Local CPU sampling, never a production billing measurement or deployment.
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {build} from '../backend/node_modules/esbuild/lib/main.js';
import {Miniflare,convertV4MiniflareOptions} from '../backend/node_modules/miniflare/dist/src/index.js';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import {configureCatalogue,RULES_VERSION} from '../dist/engine.js';
import {rankedState,finishRankedRun,RANKED_VERSION} from '../dist/ranked-run.js';
import {OPPONENT_POLICY} from '../dist/tournament-difficulties.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const output=resolve(process.argv[2]??join(tmpdir(),'11-0-0-ranked-replay.json'));
const db=openDatabase(':memory:');let catalogue;try{catalogue=await readCatalogue(db);}finally{db.close();}
configureCatalogue(catalogue);
const scenarios=[];
for(const difficulty of ['normal','master','grandmaster'])for(const seed of [1729,7411,90210]){
  const ticket={version:RANKED_VERSION,id:'00000000-0000-4000-8000-000000000001',seed,difficulty,format:'swiss',
    catalogueRelease:catalogue.metadata.release,rulesVersion:RULES_VERSION,opponentPolicy:OPPONENT_POLICY};
  const game=finishRankedRun(rankedState(ticket));scenarios.push({ticket,actions:game.ranked.actions});
}
const scratch=await mkdtemp(join(tmpdir(),'11-0-0-ranked-cpu-'));let mf,ws;
try{
  const bundle=join(scratch,'worker.mjs');
  await build({stdin:{contents:`import {configureCatalogue} from ${JSON.stringify(join(root,'dist/engine.js'))};
    import {replayRankedRun} from ${JSON.stringify(join(root,'dist/ranked-run.js'))};
    import {snapshotRun} from ${JSON.stringify(join(root,'dist/run-history.js'))};
    configureCatalogue(${JSON.stringify(catalogue)});
    export default {async fetch(request){const {ticket,actions}=await request.json();const game=replayRankedRun(ticket,actions);
      const run=snapshotRun(game,'2026-12-13T00:00:00Z');return Response.json({summary:run.summary,rank:run.rank});}};`,resolveDir:scratch},
    bundle:true,format:'esm',platform:'browser',outfile:bundle});
  const bundleSha256=createHash('sha256').update(await readFile(bundle)).digest('hex');
  mf=new Miniflare(convertV4MiniflareOptions({rootPath:scratch,modulesRoot:scratch,modules:true,scriptPath:bundle,compatibilityDate:'2026-10-01',inspectorPort:0}));
  await mf.ready;const inspector=await mf.getInspectorURL();inspector.protocol='http:';
  const targets=await(await fetch(new URL('/json',inspector))).json();
  ws=new WebSocket(targets[0].webSocketDebuggerUrl);await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
  let sequence=0;const pending=new Map();
  ws.onmessage=event=>{const message=JSON.parse(event.data);if(message.id){pending.get(message.id)?.(message);pending.delete(message.id);}};
  const command=(method,params={})=>new Promise((res,rej)=>{const id=++sequence;pending.set(id,message=>message.error?rej(new Error(message.error.message)):res(message.result));ws.send(JSON.stringify({id,method,params}));});
  await command('Profiler.enable');await command('Profiler.setSamplingInterval',{interval:100});
  const clockTicksPerSecond=Number(execFileSync('/usr/bin/getconf',['CLK_TCK'],{encoding:'utf8'}).trim());
  const children=(await readFile(`/proc/${process.pid}/task/${process.pid}/children`,'utf8')).trim().split(/\s+/).filter(Boolean);
  let workerdPid;
  for(const pid of children)if((await readFile(`/proc/${pid}/comm`,'utf8')).trim()==='workerd')workerdPid=pid;
  if(!workerdPid)throw new Error('Cannot find this audit process’s local workerd child for CPU accounting.');
  const cpuTicks=async()=>{const stat=await readFile(`/proc/${workerdPid}/stat`,'utf8');const fields=stat.slice(stat.lastIndexOf(')')+2).split(' ');return Number(fields[11])+Number(fields[12]);};
  const measurements=[];
  for(const scenario of scenarios){
    const beforeCpu=await cpuTicks();await command('Profiler.start');const start=performance.now();
    const response=await mf.dispatchFetch('http://localhost/replay',{method:'POST',body:JSON.stringify(scenario)});
    if(!response.ok)throw new Error(`Replay failed: ${response.status} ${await response.text()}`);
    const score=await response.json(),wallMs=performance.now()-start,{profile}=await command('Profiler.stop');
    const idle=new Set(profile.nodes.filter(node=>node.callFrame.functionName==='(idle)').map(node=>node.id));
    const sampledActiveMs=profile.timeDeltas.reduce((sum,delta,i)=>sum+(idle.has(profile.samples[i])?0:delta),0)/1000;
    const workerdProcessCpuMs=((await cpuTicks())-beforeCpu)*1000/clockTicksPerSecond;
    const row={workerdProcessCpuMs,difficulty:scenario.ticket.difficulty,seed:scenario.ticket.seed,decisions:scenario.actions.length,sampledActiveMs,wallMs,...score};
    measurements.push(row);console.log(JSON.stringify(row));
  }
  await mkdir(dirname(output),{recursive:true});
  const miniflare=JSON.parse(await readFile(new URL('../backend/node_modules/miniflare/package.json',import.meta.url),'utf8'));
  await writeFile(output,JSON.stringify({measuredAt:new Date().toISOString(),catalogueRelease:catalogue.metadata.release,rulesVersion:RULES_VERSION,
    opponentPolicy:OPPONENT_POLICY,replayVersion:RANKED_VERSION,bundleSha256,node:process.version,miniflare:miniflare.version,
    clockTicksPerSecond,method:'Linux workerd child-process user+system CPU ticks (includes profiler/transport overhead, excludes descheduled wall time), plus local workerd V8 CPU profiler, 100 microsecond samples, exclude only idle. Includes replay and snapshot scoring. Not Cloudflare metered CPU; wall includes local transport/profiler overhead. Client transcript generation excluded. Linux /proc is required for actual process CPU accounting.',measurements},null,2)+'\n');
  console.log(`Saved ${output}`);
}finally{ws?.close();await mf?.dispose();await rm(scratch,{recursive:true,force:true});}
