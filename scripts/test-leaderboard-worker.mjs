// Optional integration suite: real workerd and local D1; no browser/account I/O.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from '../backend/node_modules/esbuild/lib/main.js';
import {Miniflare,convertV4MiniflareOptions} from '../backend/node_modules/miniflare/dist/src/index.js';
import {configureCatalogue} from '../dist/engine.js';
import {rankedState,finishRankedRun} from '../dist/ranked-run.js';
import {snapshotRun} from '../dist/run-history.js';
import {digest,token} from '../server/leaderboard-auth.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const scratch=await mkdtemp(join(tmpdir(),'11-0-0-worker-test-'));
let mf;
test('Worker and local D1 issue, replay, rank and reject duplicate submissions',async()=>{
  try{
    const scriptPath=join(scratch,'worker.mjs');
    await build({entryPoints:[join(root,'backend/leaderboard/worker.mjs')],bundle:true,format:'esm',platform:'browser',outfile:scriptPath});
    mf=new Miniflare(convertV4MiniflareOptions({rootPath:scratch,modulesRoot:scratch,modules:true,scriptPath,compatibilityDate:'2026-10-01',
      d1Databases:{LEADERBOARD_DB:'local-leaderboard-test'},bindings:{RATE_LIMIT_SALT:'local-test-only',ALLOWED_ORIGINS:'http://localhost:4174',AUTH_RETURN_URLS:'http://localhost:4174/'}}));
    await mf.ready;const db=await mf.getD1Database('LEADERBOARD_DB');
    for(const name of (await readdir(join(root,'drizzle'))).filter(n=>n.endsWith('.sql')).sort()){
      const sql=await readFile(join(root,'drizzle',name),'utf8');
      await db.batch(sql.split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean).map(s=>db.prepare(s)));
    }
    const session=token(),now=Math.floor(Date.now()/1000);
    await db.prepare('INSERT INTO leaderboard_accounts VALUES (?,?,?,?,?)').bind('test-account','test','123','Local player',now).run();
    await db.prepare('INSERT INTO leaderboard_sessions VALUES (?,?,?)').bind(await digest(session),'test-account',now+3600).run();
    const headers={Origin:'http://localhost:4174',Authorization:`Bearer ${session}`,'Content-Type':'application/json'};
    const call=(path,method='GET',body)=>mf.dispatchFetch(`http://localhost/v1${path}`,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})});
    const configured=await call('/config');assert.match(configured.headers.get('Access-Control-Expose-Headers'),/Retry-After/);
    const config=await configured.json();assert.ok(config.catalogueRelease);
    // Without OAuth credentials, sign-in returns to the app with a fixed code rather than a JSON page.
    const signIn=await mf.dispatchFetch('http://localhost/v1/auth/start?return_to=http%3A%2F%2Flocalhost%3A4174%2F',{redirect:'manual'});
    assert.equal(signIn.status,302);assert.equal(signIn.headers.get('Location'),'http://localhost:4174/#leaderboard_error=configuration');
    const issued=await call('/runs','POST',{...config,difficulty:'normal',format:'swiss'});assert.equal(issued.status,201);const ticket=await issued.json();
    const catalogue=JSON.parse(await readFile(join(root,'cloudflare/leaderboard/.generated/catalogue.json'),'utf8'));configureCatalogue(catalogue);
    const game=finishRankedRun(rankedState(ticket)),expected=snapshotRun(game);
    const malformed=await call(`/runs/${ticket.id}/submissions`,'POST',{actions:'not a list'});
    assert.equal(malformed.status,400);assert.deepEqual(await malformed.json(),{error:'submission'});
    const submitted=await call(`/runs/${ticket.id}/submissions`,'POST',{actions:game.ranked.actions,mp:999});
    assert.equal(submitted.status,200,await submitted.clone().text());const scored=await submitted.json();
    assert.deepEqual(scored.summary,expected.summary);assert.equal(scored.rank,expected.rank);
    assert.equal((await call(`/runs/${ticket.id}/submissions`,'POST',{actions:game.ranked.actions})).status,409);
    const query=new URLSearchParams({difficulty:'normal',catalogue:config.catalogueRelease,rules:config.rulesVersion,field:config.opponentPolicy});
    const board=await mf.dispatchFetch(`http://localhost/v1/boards?${query}`);
    assert.equal(board.status,200);const rows=(await board.json()).entries;assert.equal(rows.length,1);assert.equal(rows[0].displayName,'Local player');assert.equal(rows[0].mp,expected.summary.mp);
    const stored=await db.prepare('SELECT status,decisions FROM leaderboard_runs WHERE id=?').bind(ticket.id).first();
    assert.equal(stored.status,'accepted');assert.deepEqual(JSON.parse(stored.decisions),game.ranked.actions);
    assert.equal((await db.prepare('PRAGMA foreign_key_check').all()).results.length,0);
  }finally{await mf?.dispose();await rm(scratch,{recursive:true,force:true});}
});
