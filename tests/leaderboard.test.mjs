import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import {configureCatalogue,validSave,rotateReserve} from '../dist/engine.js';
import {rankedState,rankedAction,completeRankedDraft,finishRankedRun,replayRankedRun} from '../dist/ranked-run.js';
import {snapshotRun,compareRuns} from '../dist/run-history.js';
import {readFileSync} from 'node:fs';
import {copy} from '../dist/content.js';
import {leaderboardFetch,currentBoard,boardKey,cleanupLeaderboard,rateLimit,BEST_UPSERT_SQL} from '../server/leaderboard.mjs';
import {digest,challenge,token} from '../server/leaderboard-auth.mjs';
import {RANKED_VERSION} from '../dist/ranked-protocol.js';
const database=openDatabase(':memory:');configureCatalogue(await readCatalogue(database));
const sqlite=database.sqlite;
// Exercise production SQL and migrations through a minimal D1 API adapter.
const prepare=sql=>({bind(...params){return {async first(){return sqlite.prepare(sql).get(...params)??null;},async run(){return sqlite.prepare(sql).run(...params);},async all(){return {results:sqlite.prepare(sql).all(...params)};}};}});
const db={prepare,async batch(queries){sqlite.exec('BEGIN');try{const results=[];for(const query of queries)results.push(await query.run());sqlite.exec('COMMIT');return results;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
const now=1797120000,origin='http://localhost:4174';
const env={LEADERBOARD_DB:db,RATE_LIMIT_SALT:'test-only',ALLOWED_ORIGINS:origin,AUTH_RETURN_URLS:`${origin}/11-0-0/`,
  AUTH_CALLBACK_URL:'https://example.workers.dev/v1/auth/callback',OAUTH_PROVIDER:'github',OAUTH_CLIENT_ID:'test-id',OAUTH_CLIENT_SECRET:'test-secret',
  OAUTH_AUTHORIZE_URL:'https://github.com/login/oauth/authorize',OAUTH_TOKEN_URL:'https://github.com/login/oauth/access_token',OAUTH_USER_URL:'https://api.github.com/user'};
const session=token();sqlite.prepare('INSERT INTO leaderboard_accounts VALUES (?,?,?,?,?)').run('account','github','123','Captain',now);
sqlite.prepare('INSERT INTO leaderboard_sessions VALUES (?,?,?)').run(await digest(session),'account',now+86400);
const call=(path,{method='GET',body,auth=true,headers={},at=now,fetcher}={})=>leaderboardFetch(new Request(`https://example.workers.dev/v1${path}`,{
  method,headers:{Origin:origin,...(auth?{Authorization:`Bearer ${session}`} : {}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...headers},
  ...(body===undefined?{}:{body:JSON.stringify(body)})}),env,{now:at,fetcher,log:()=>{}});
const issue=async(difficulty='normal',format='swiss')=>{const response=await call('/runs',{method:'POST',body:{...currentBoard(difficulty),format}});assert.equal(response.status,201,await response.clone().text());return response.json();};
let firstTicket,firstGame,firstScore;
test('ranked replay reproduces seeded drafts, manual lineups and complete shared-engine reports',async()=>{
  firstTicket=await issue();let game=completeRankedDraft(rankedState(firstTicket));
  game=rankedAction(game,{type:'start'});
  let lineup=rotateReserve(game.tournament,2).squad;lineup=[lineup[2],lineup[0],lineup[3],lineup[1],lineup[4]];
  game=rankedAction(game,{type:'play',lineup});firstGame=finishRankedRun(game);
  const replay=replayRankedRun(firstTicket,firstGame.ranked.actions);
  assert.deepEqual(replay,firstGame);assert.equal(validSave(firstGame),true);
  assert.deepEqual(replayRankedRun(firstTicket,firstGame.ranked.actions),replay);
  firstScore=snapshotRun(firstGame,new Date(now*1000).toISOString());
  for(const actions of [[],firstGame.ranked.actions.slice(0,-1),[...firstGame.ranked.actions,{type:'draw'}],
    [{type:'pick',id:firstGame.squad[0],slot:0}],Array(129).fill({type:'draw'}),[{type:'draw',seed:1}]])
    assert.throws(()=>replayRankedRun(firstTicket,actions));
  const tampered=structuredClone(firstGame.ranked.actions);tampered.find(a=>a.type==='play').lineup[0]='forged';
  assert.throws(()=>replayRankedRun(firstTicket,tampered));
  assert.throws(()=>replayRankedRun({...firstTicket,seed:-1},firstGame.ranked.actions));
});
test('public boards require no sign-in; submissions calculate scores and reject concurrent duplicates',async()=>{
  const payload={actions:firstGame.ranked.actions,score:{mp:999},seed:0};
  const responses=await Promise.all([call(`/runs/${firstTicket.id}/submissions`,{method:'POST',body:payload}),call(`/runs/${firstTicket.id}/submissions`,{method:'POST',body:payload})]);
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
  const accepted=await responses.find(r=>r.status===200).json();assert.deepEqual(accepted.summary,firstScore.summary);assert.equal(accepted.rank,firstScore.rank);
  const query=new URLSearchParams({difficulty:firstTicket.difficulty,catalogue:firstTicket.catalogueRelease,rules:firstTicket.rulesVersion,field:firstTicket.opponentPolicy});
  const board=await call(`/boards?${query}`,{auth:false});assert.equal(board.status,200);const entries=(await board.json()).entries;
  assert.equal(entries.length,1);assert.equal(entries[0].displayName,'Captain');assert.equal(entries[0].mp,firstScore.summary.mp);
  query.set('rules','old-rules');assert.equal((await(await call(`/boards?${query}`,{auth:false})).json()).entries.length,0);
  assert.equal((await call(`/runs/${firstTicket.id}`,{auth:false})).status,401);
});
test('every run is issued a server seed and account best follows the existing tiebreaks',async()=>{
  const ticket=await issue();assert.notEqual(ticket.id,firstTicket.id);assert.ok(Number.isInteger(ticket.seed));
  const game=finishRankedRun(rankedState(ticket));const score=snapshotRun(game,new Date((now+1)*1000).toISOString());
  assert.equal((await call(`/runs/${ticket.id}/submissions`,{method:'POST',body:{actions:game.ranked.actions},at:now+1})).status,200);
  const best=sqlite.prepare('SELECT * FROM leaderboard_best WHERE board=?').get(boardKey(firstTicket));
  assert.equal(best.run_id,compareRuns(firstScore,score)<=0?firstTicket.id:ticket.id);
  // Exact ties retain the earlier accepted run, matching keepBestRuns.
  const row=sqlite.prepare('SELECT * FROM leaderboard_runs WHERE id=?').get(best.run_id);
  assert.equal(row.mp,best.mp);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM leaderboard_runs WHERE account_id=?').get('account').n,2);
});
test('a failed D1 publication leaves the same offline-finished run retryable',async()=>{
  const ticket=await issue(),game=finishRankedRun(rankedState(ticket)),payload={actions:game.ranked.actions};
  const request=new Request(`https://example.workers.dev/v1/runs/${ticket.id}/submissions`,{method:'POST',headers:{Origin:origin,Authorization:`Bearer ${session}`,'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const failed=await leaderboardFetch(request,{...env,LEADERBOARD_DB:{...db,batch:async()=>{throw new Error('temporary D1 failure');}}},{now,log:()=>{}});
  assert.equal(failed.status,503);assert.equal(sqlite.prepare('SELECT status FROM leaderboard_runs WHERE id=?').get(ticket.id).status,'issued');
  assert.equal((await call(`/runs/${ticket.id}/submissions`,{method:'POST',body:payload})).status,200);
  const versions=await(await call('/boards/versions',{auth:false})).json();assert.ok(versions.versions.some(v=>boardKey(v)===boardKey(ticket)));
});
test('atomic best-result SQL matches every existing ranking tiebreak and retains exact ties',()=>{
  const baseline={summary:{mp:16,w:7,sb:350,bp:26},rank:4,completedAt:'2026-12-13T00:00:00Z',id:'first'};
  const candidates=[{mp:17,w:6,rank:9,sb:300,bp:20},{mp:16,w:8,rank:9,sb:300,bp:20},
    {mp:16,w:7,rank:3,sb:300,bp:20},{mp:16,w:7,rank:4,sb:351,bp:20},
    {mp:16,w:7,rank:4,sb:350,bp:26.5},{mp:16,w:7,rank:4,sb:350,bp:26},
    {mp:15,w:8,rank:1,sb:400,bp:30}];
  const secondId=sqlite.prepare('SELECT id FROM leaderboard_runs WHERE id<>? LIMIT 1').get(firstTicket.id).id;
  candidates.forEach((candidate,index)=>{
    const board=`ordering-${index}`,sql=sqlite.prepare(BEST_UPSERT_SQL),b=baseline.summary;
    sql.run(board,'account',firstTicket.id,baseline.completedAt,b.mp,b.w,baseline.rank,b.sb,b.bp);
    sql.run(board,'account',secondId,'2026-12-13T00:00:01Z',candidate.mp,candidate.w,candidate.rank,candidate.sb,candidate.bp);
    const report={summary:{mp:candidate.mp,w:candidate.w,sb:candidate.sb,bp:candidate.bp},rank:candidate.rank,completedAt:'2026-12-13T00:00:01Z',id:'second'};
    const expected=compareRuns(baseline,report)<=0?firstTicket.id:secondId;
    assert.equal(sqlite.prepare('SELECT run_id FROM leaderboard_best WHERE board=?').get(board).run_id,expected,`tiebreak ${index}`);
    sqlite.prepare('DELETE FROM leaderboard_best WHERE board=?').run(board);
  });
});
test('invalid replays are terminal, foreign accounts cannot submit, and versions cannot be forged',async()=>{
  const ticket=await issue('master');
  const wrong=await call('/runs',{method:'POST',body:{...currentBoard('normal'),catalogueRelease:'old',format:'swiss'}});assert.equal(wrong.status,409);
  const failed=await call(`/runs/${ticket.id}/submissions`,{method:'POST',body:{actions:[{type:'start'}]}});assert.equal(failed.status,422);
  assert.equal((await call(`/runs/${ticket.id}/submissions`,{method:'POST',body:{actions:[]}})).status,409);
  const other=token();sqlite.prepare('INSERT INTO leaderboard_accounts VALUES (?,?,?,?,?)').run('other','github','456','Other',now);
  sqlite.prepare('INSERT INTO leaderboard_sessions VALUES (?,?,?)').run(await digest(other),'other',now+86400);
  assert.equal((await call(`/runs/${firstTicket.id}`,{headers:{Authorization:`Bearer ${other}`}})).status,404);
});
test('origins, JSON size, display names, sessions and atomic rate limits are enforced',async()=>{
  assert.equal((await call('/config',{auth:false,headers:{Origin:'https://evil.invalid'}})).status,403);
  assert.equal((await call('/config',{auth:false})).headers.get('Access-Control-Allow-Origin'),origin);
  assert.equal((await call('/me',{headers:{Authorization:`Bearer ${'0'.repeat(64)}`}})).status,401);
  for(const name of ['', 'a'.repeat(31),'<script>','name\n'])assert.equal((await call('/me',{method:'PATCH',body:{displayName:name}})).status,400);
  assert.equal((await call('/me',{method:'PATCH',body:{displayName:'José ♞'}})).status,200);
  assert.equal((await(await call('/me')).json()).displayName,'José ♞');
  assert.equal((await call('/runs',{method:'POST',body:{text:'x'.repeat(33000)}})).status,413);
  await rateLimit(db,'test',1,60,now);await assert.rejects(rateLimit(db,'test',1,60,now),error=>error.status===429);
  await rateLimit(db,'test',1,60,now+60);
});
test('OAuth uses PKCE, a browser-bound state, exact callbacks and one-use session exchange',async()=>{
  const pkce=token(),state=token(),returnTo=`${origin}/11-0-0/`;
  const params=new URLSearchParams({return_to:returnTo,challenge:await challenge(pkce),state});
  const start=await call(`/auth/start?${params}`,{auth:false});assert.equal(start.status,302);
  const location=new URL(start.headers.get('Location')),oauthState=location.searchParams.get('state'),cookie=start.headers.get('Set-Cookie').split(';')[0];
  assert.equal(location.searchParams.get('code_challenge_method'),'S256');assert.equal(location.searchParams.get('redirect_uri'),env.AUTH_CALLBACK_URL);
  // Without the browser-bound cookie the callback returns to the app with a fixed error code.
  const unbound=await call(`/auth/callback?state=${oauthState}&code=abc`,{auth:false});
  assert.equal(unbound.status,302);assert.equal(new URL(unbound.headers.get('Location')).hash,'#leaderboard_error=auth_callback');
  let providerCalls=0;
  const fetcher=async(url,options)=>{
    providerCalls++;
    if(String(url)===env.OAUTH_TOKEN_URL){assert.equal(options.body.get('client_secret'),'test-secret');assert.equal(await challenge(options.body.get('code_verifier')),location.searchParams.get('code_challenge'));return Response.json({access_token:'provider-only'});}
    assert.equal(options.headers.Authorization,'Bearer provider-only');return Response.json({id:789,login:'New player'});
  };
  const callback=await call(`/auth/callback?state=${oauthState}&code=abc`,{auth:false,headers:{Cookie:cookie},fetcher});assert.equal(callback.status,302);assert.equal(providerCalls,2);
  const handoff=new URL(callback.headers.get('Location'));assert.equal(handoff.origin+handoff.pathname,returnTo);
  const fragment=new URLSearchParams(handoff.hash.slice(1));assert.equal(fragment.get('state'),state);const code=fragment.get('leaderboard_login');
  assert.equal((await call('/auth/exchange',{method:'POST',auth:false,body:{code,verifier:token()}})).status,400);
  const exchanged=await call('/auth/exchange',{method:'POST',auth:false,body:{code,verifier:pkce}});assert.equal(exchanged.status,200);
  const sessionToken=(await exchanged.json()).token;
  assert.equal((await call('/me',{headers:{Authorization:`Bearer ${sessionToken}`}})).status,200);
  assert.equal((await call('/auth/exchange',{method:'POST',auth:false,body:{code,verifier:pkce}})).status,400);
  assert.equal((await call('/auth/logout',{method:'POST',body:{},headers:{Authorization:`Bearer ${sessionToken}`}})).status,200);
  assert.equal((await call('/me',{headers:{Authorization:`Bearer ${sessionToken}`}})).status,401);
});
// Each case below triggers one server error code. Separate clock minutes keep the
// per-minute IP and authentication limiter buckets of these requests apart.
let minute=10;
const tick=()=>now+60*(minute++);
const later=(path,options={})=>call(path,{at:tick(),...options});
const raw=(path,init)=>leaderboardFetch(new Request(`https://example.workers.dev/v1${path}`,init),env,{now:tick(),log:()=>{}});
const fragment=response=>Object.fromEntries(new URLSearchParams(new URL(response.headers.get('Location')).hash.slice(1)));
const pkcePair=async()=>{const verifier=token();return {state:token(),challenge:await challenge(verifier)};};
async function startedSignIn(){
  const {state,challenge:pkce}=await pkcePair(),at=tick();
  const start=await call(`/auth/start?${new URLSearchParams({return_to:`${origin}/11-0-0/`,challenge:pkce,state})}`,{auth:false,at});
  return {at,oauthState:new URL(start.headers.get('Location')).searchParams.get('state'),cookie:start.headers.get('Set-Cookie').split(';')[0]};
}
const serverCodes=['server/leaderboard.mjs','server/leaderboard-auth.mjs'].flatMap(file=>
  [...readFileSync(new URL(`../${file}`,import.meta.url),'utf8').matchAll(/new ApiError\('([a-z_]+)'/g)].map(m=>m[1]));
const errorCases={
  origin:async()=>call('/config',{auth:false,headers:{Origin:'https://evil.invalid'}}),
  configuration:async()=>leaderboardFetch(new Request('https://example.workers.dev/v1/config'),{...env,RATE_LIMIT_SALT:''},{now:tick()}),
  not_found:async()=>later('/runs/00000000-0000-4000-8000-000000000000'),
  rate_limit:async()=>{const at=tick();for(let i=0;i<120;i++)await call('/config',{auth:false,at});return call('/config',{auth:false,at});},
  json_required:async()=>raw('/me',{method:'PATCH',headers:{Origin:origin,Authorization:`Bearer ${session}`,'Content-Type':'text/plain'},body:'{}'}),
  too_large:async()=>later('/runs',{method:'POST',body:{text:'x'.repeat(33000)}}),
  invalid_json:async()=>raw('/me',{method:'PATCH',headers:{Origin:origin,Authorization:`Bearer ${session}`,'Content-Type':'application/json'},body:'{'}),
  board:async()=>later('/boards?difficulty=impossible',{auth:false}),
  sign_in:async()=>later('/me',{auth:false}),
  display_name:async()=>later('/me',{method:'PATCH',body:{displayName:'<b>'}}),
  run_request:async()=>later('/runs',{method:'POST',body:{...currentBoard('normal'),format:'blitz'}}),
  version_changed:async()=>later('/runs',{method:'POST',body:{...currentBoard('normal'),rulesVersion:'old',format:'swiss'}}),
  duplicate:async()=>later(`/runs/${firstTicket.id}/submissions`,{method:'POST',body:{actions:firstGame.ranked.actions}}),
  invalid_replay:async()=>{const ticket=await issue('grandmaster');return later(`/runs/${ticket.id}/submissions`,{method:'POST',body:{actions:[{type:'start'}]}});},
  submission:async()=>{const ticket=await issue('grandmaster');return later(`/runs/${ticket.id}/submissions`,{method:'POST',body:{actions:'start'}});},
  auth_request:async()=>later('/auth/exchange',{method:'POST',auth:false,body:{code:'x',verifier:'y'}}),
  auth_expired:async()=>later('/auth/exchange',{method:'POST',auth:false,body:{code:token(),verifier:token()}}),
  auth_callback:async()=>later(`/auth/callback?state=${token()}&code=abc`,{auth:false}),
  auth_denied:async()=>{const {at,oauthState,cookie}=await startedSignIn();return call(`/auth/callback?state=${oauthState}&error=access_denied`,{auth:false,at,headers:{Cookie:cookie}});},
  auth_provider:async()=>{const {at,oauthState,cookie}=await startedSignIn();return call(`/auth/callback?state=${oauthState}&code=abc`,{auth:false,at,headers:{Cookie:cookie},fetcher:async()=>new Response('no',{status:500})});},
  starts_paused:async()=>leaderboardFetch(new Request('https://example.workers.dev/v1/runs',{method:'POST',headers:{Origin:origin,Authorization:`Bearer ${session}`,'Content-Type':'application/json'},
    body:JSON.stringify({...currentBoard('normal'),format:'swiss'})}),{...env,RANKED_STARTS_PAUSED:'true'},{now:tick(),log:()=>{}}),
  unavailable:async()=>{const {at,oauthState,cookie}=await startedSignIn();return call(`/auth/callback?state=${oauthState}&code=abc`,{auth:false,at,headers:{Cookie:cookie},fetcher:async()=>{throw new TypeError('network');}});},
};
test('every error code the server can return has player-facing copy and a triggering case',async()=>{
  for(const code of new Set([...serverCodes,'unavailable'])){
    assert.ok(Object.hasOwn(copy.leaderboard.errors,code),`copy for ${code}`);
    assert.ok(errorCases[code],`a test case for ${code}`);
  }
  for(const [code,trigger] of Object.entries(errorCases)){
    const response=await trigger();
    const received=response.status===302?fragment(response).leaderboard_error:(await response.json()).error;
    assert.equal(received,code,`${code}: status ${response.status}`);
  }
});
test('rate limits expose their wait to the cross-origin app',async()=>{
  const at=tick();
  for(let i=0;i<120;i++)await call('/config',{auth:false,at:at+5});
  const limited=await call('/config',{auth:false,at:at+5});
  assert.equal(limited.status,429);assert.equal(limited.headers.get('Retry-After'),'55');
  assert.match(limited.headers.get('Access-Control-Expose-Headers'),/Retry-After/);
  assert.deepEqual(await limited.json(),{error:'rate_limit',retryAfter:55});
  // Sign-in navigations return to the app with the same wait.
  const authAt=tick();
  for(let i=0;i<12;i++)await call(`/auth/start?return_to=x`,{auth:false,at:authAt});
  const redirected=await call(`/auth/start?${new URLSearchParams({return_to:`${origin}/11-0-0/`})}`,{auth:false,at:authAt});
  assert.equal(redirected.status,302);assert.deepEqual(fragment(redirected),{leaderboard_error:'rate_limit',retry_after:'60'});
});
test('sign-in failures return only to allowlisted application URLs, or stay JSON without one',async()=>{
  const evil=await later(`/auth/start?${new URLSearchParams({return_to:'https://evil.invalid/',challenge:'x',state:token()})}`,{auth:false});
  assert.equal(evil.status,302);assert.equal(new URL(evil.headers.get('Location')).origin+new URL(evil.headers.get('Location')).pathname,`${origin}/11-0-0/`);
  const {at,oauthState,cookie}=await startedSignIn();
  const denied=await call(`/auth/callback?state=${oauthState}&error=access_denied`,{auth:false,at,headers:{Cookie:cookie}});
  assert.equal(fragment(denied).leaderboard_error,'auth_denied');assert.match(denied.headers.get('Set-Cookie'),/lb_oauth=;.*Max-Age=0/);
  assert.equal(fragment(await call(`/auth/callback?state=${oauthState}&error=access_denied`,{auth:false,at,headers:{Cookie:cookie}})).leaderboard_error,
    'auth_expired','a cancelled sign-in is one-use');
  const plain=await leaderboardFetch(new Request(`https://example.workers.dev/v1/auth/callback?state=${token()}&code=a`),{...env,AUTH_RETURN_URLS:''},{now:tick()});
  assert.equal(plain.status,503);assert.deepEqual(await plain.json(),{error:'configuration'});
});
test('pausing new runs for a version change still accepts runs already started',async()=>{
  const paused={...env,RANKED_STARTS_PAUSED:'1'},ticket=await issue('master'),game=finishRankedRun(rankedState(ticket));
  const send=(path,init={})=>leaderboardFetch(new Request(`https://example.workers.dev/v1${path}`,{...init,headers:{Origin:origin,Authorization:`Bearer ${session}`,'Content-Type':'application/json'}}),paused,{now:tick(),log:()=>{}});
  assert.equal((await(await send('/config')).json()).startsPaused,true);
  assert.equal((await(await call('/config',{auth:false,at:tick()})).json()).startsPaused,undefined);
  const start=await send('/runs',{method:'POST',body:JSON.stringify({...currentBoard('normal'),format:'swiss'})});
  assert.equal(start.status,503);assert.deepEqual(await start.json(),{error:'starts_paused'});
  assert.equal((await send(`/runs/${ticket.id}/submissions`,{method:'POST',body:JSON.stringify({actions:game.ranked.actions})})).status,200);
});
test('a malformed submission body keeps the run open; legal decisions are still replayed',async()=>{
  const ticket=await issue('master'),game=finishRankedRun(rankedState(ticket));
  for(const body of [{},{actions:[]},{actions:[{type:'warp'}]},{actions:Array(129).fill({type:'draw'})},{actions:'x'}]){
    const response=await later(`/runs/${ticket.id}/submissions`,{method:'POST',body});
    assert.equal(response.status,400);assert.deepEqual(await response.json(),{error:'submission'});
  }
  assert.equal(sqlite.prepare('SELECT status FROM leaderboard_runs WHERE id=?').get(ticket.id).status,'issued');
  const accepted=await later(`/runs/${ticket.id}/submissions`,{method:'POST',body:{actions:game.ranked.actions}});
  assert.equal(accepted.status,200);
});
test('after a version change old boards stay browsable and old issued runs stay open',async()=>{
  // Rows as an earlier Worker would have written them under another rules version.
  const previous={...currentBoard('normal'),rulesVersion:'previous-rules',version:1},at=tick();
  const insertRun=sqlite.prepare(`INSERT INTO leaderboard_runs(id,account_id,seed,difficulty,format,catalogue_release,rules_version,
    opponent_policy,replay_version,issued_at,status,completed_at,mp,wins,rank,sb,bp) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const accepted='00000000-0000-4000-8000-00000000a001',pending='00000000-0000-4000-8000-00000000a002';
  insertRun.run(accepted,'account',7,'normal','swiss',previous.catalogueRelease,previous.rulesVersion,previous.opponentPolicy,1,now,
    'accepted','2026-12-01T00:00:00.000Z',19,9,2,301.5,31);
  insertRun.run(pending,'account',8,'normal','round-robin',previous.catalogueRelease,previous.rulesVersion,previous.opponentPolicy,1,now,
    'issued',null,null,null,null,null,null);
  sqlite.prepare('INSERT INTO leaderboard_best VALUES (?,?,?,?,?,?,?,?,?)').run(boardKey(previous),'account',accepted,'2026-12-01T00:00:00.000Z',19,9,2,301.5,31);
  const before=sqlite.prepare('SELECT * FROM leaderboard_runs WHERE id=?').get(accepted);
  // A run started before the change cannot be scored by these rules and is not rejected for it.
  const ticket=await issue(),game=finishRankedRun(rankedState(ticket));
  const stale=await call(`/runs/${pending}/submissions`,{method:'POST',body:{actions:game.ranked.actions},at});
  assert.equal(stale.status,409);assert.deepEqual(await stale.json(),{error:'version_changed'});
  assert.equal((await(await call(`/runs/${pending}`,{at})).json()).status,'issued');
  // The old board keeps its result, unscored by the current rules, beside the current board.
  const versions=(await(await call('/boards/versions',{auth:false,at})).json()).versions;
  assert.ok(versions.some(v=>boardKey(v)===boardKey(previous)));
  const query=identity=>new URLSearchParams({difficulty:identity.difficulty,catalogue:identity.catalogueRelease,rules:identity.rulesVersion,
    field:identity.opponentPolicy,replay:String(identity.version)});
  const old=await(await call(`/boards?${query(previous)}`,{auth:false,at})).json();
  assert.deepEqual(old.entries.map(e=>[e.id,e.mp,e.wins,e.rank,e.sb,e.bp,e.format]),[[accepted,19,9,2,301.5,31,'swiss']]);
  assert.ok((await(await call(`/boards?${query({...currentBoard('normal'),version:RANKED_VERSION})}`,{auth:false,at})).json())
    .entries.every(e=>e.id!==accepted));
  // A new run under the current identity opens its own board; the old one is untouched.
  assert.equal((await call(`/runs/${ticket.id}/submissions`,{method:'POST',body:{actions:game.ranked.actions},at})).status,200);
  assert.deepEqual(sqlite.prepare('SELECT * FROM leaderboard_runs WHERE id=?').get(accepted),before);
  assert.equal(sqlite.prepare('SELECT run_id FROM leaderboard_best WHERE board=?').get(boardKey(previous)).run_id,accepted);
});
test('cleanup removes expired credentials and limiter buckets without changing results',async()=>{
  await cleanupLeaderboard(env,now+8*86400);assert.equal(sqlite.prepare('SELECT count(*) AS n FROM leaderboard_sessions').get().n,0);
  assert.ok(sqlite.prepare('SELECT count(*) AS n FROM leaderboard_best').get().n>0);
  assert.equal(sqlite.prepare('PRAGMA foreign_key_check').all().length,0);
});
test.after(()=>database.close());
