import {ApiError,accountFor,authRoute,authFailure,navigationRoute,digest,statements,list,validName} from './leaderboard-auth.mjs';
import {replayRankedRun,RANKED_VERSION,MAX_RANKED_ACTIONS} from '../dist/ranked-run.js';
import {validRankedAction} from '../dist/ranked-protocol.js';
import {clearPlanningCaches} from '../dist/engine-catalogue.js';
import {CATALOGUE,RULES_VERSION,standings} from '../dist/engine.js';
import {DIFFICULTIES,OPPONENT_POLICY} from '../dist/tournament-difficulties.js';
export const BEST_UPSERT_SQL=`INSERT INTO leaderboard_best(board,account_id,run_id,completed_at,mp,wins,rank,sb,bp) VALUES (?,?,?,?,?,?,?,?,?)
      ON CONFLICT(board,account_id) DO UPDATE SET run_id=excluded.run_id,completed_at=excluded.completed_at,
      mp=excluded.mp,wins=excluded.wins,rank=excluded.rank,sb=excluded.sb,bp=excluded.bp
      WHERE excluded.mp>mp OR (excluded.mp=mp AND excluded.wins>wins) OR
      (excluded.mp=mp AND excluded.wins=wins AND excluded.rank<rank) OR
      (excluded.mp=mp AND excluded.wins=wins AND excluded.rank=rank AND excluded.sb>sb) OR
      (excluded.mp=mp AND excluded.wins=wins AND excluded.rank=rank AND excluded.sb=sb AND excluded.bp>bp)`;
const identifier=value=>typeof value==='string'&&/^[a-z0-9][a-z0-9._/-]{0,255}$/i.test(value);
export const boardKey=identity=>JSON.stringify([identity.difficulty,identity.catalogueRelease,identity.rulesVersion,identity.opponentPolicy,identity.version??RANKED_VERSION]);
export const currentBoard=difficulty=>({difficulty,catalogueRelease:CATALOGUE.release,rulesVersion:RULES_VERSION,opponentPolicy:OPPONENT_POLICY});
export async function rateLimit(db,key,limit,seconds,now){
  const bucket=`${key}:${Math.floor(now/seconds)}`;
  const row=await statements(db,`INSERT INTO leaderboard_rate_limits VALUES (?,1,?) ON CONFLICT(key)
    DO UPDATE SET count=count+1 RETURNING count`,bucket,(Math.floor(now/seconds)+1)*seconds).first();
  if(row.count>limit){const error=new ApiError('rate_limit',429);error.retryAfter=(Math.floor(now/seconds)+1)*seconds-now;throw error;}
}
async function jsonBody(request){
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))throw new ApiError('json_required',415);
  if(Number(request.headers.get('Content-Length'))>32768)throw new ApiError('too_large',413);
  const reader=request.body?.getReader();if(!reader)throw new ApiError('invalid_json');
  const chunks=[];let length=0;
  while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>32768){await reader.cancel();throw new ApiError('too_large',413);}chunks.push(value);}
  const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  try{return JSON.parse(new TextDecoder().decode(bytes));}catch{throw new ApiError('invalid_json');}
}
function ticketFor(row){return {version:row.replay_version,id:row.id,seed:row.seed,difficulty:row.difficulty,format:row.format,
  catalogueRelease:row.catalogue_release,rulesVersion:row.rules_version,opponentPolicy:row.opponent_policy};}
const result=row=>({id:row.id,status:row.status,summary:row.mp===null?null:{mp:row.mp,w:row.wins,sb:row.sb,bp:row.bp},rank:row.rank});
export async function cleanupLeaderboard(env,now=Math.floor(Date.now()/1000)){
  const db=env.LEADERBOARD_DB;
  await db.batch(['leaderboard_sessions','leaderboard_oauth','leaderboard_codes','leaderboard_rate_limits'].map(table=>
    statements(db,`DELETE FROM ${table} WHERE expires_at<=?`,now)));
}
// All storage mutations are SQL statements; uniqueness and compare-and-swap work
// across Worker isolates. No process-local limiter or account-best cache is used.
export async function leaderboardFetch(request,env,{now=Math.floor(Date.now()/1000),fetcher=fetch,log=console.log}={}){
  const origin=request.headers.get('Origin'),allowed=list(env.ALLOWED_ORIGINS),url=new URL(request.url);
  const cors={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Vary':'Origin'};
  // Retry-After must be exposed for the cross-origin app to read the wait.
  if(origin&&allowed.includes(origin))Object.assign(cors,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET, POST, PATCH, OPTIONS','Access-Control-Expose-Headers':'Retry-After'});
  const respond=response=>{const headers=new Headers(response.headers);for(const [key,value]of Object.entries(cors))headers.set(key,value);return new Response(response.body,{status:response.status,headers});};
  const path=url.pathname.replace(/\/$/,'').replace(/^\/v1(?=\/|$)/,'');
  try{
    if(origin&&!allowed.includes(origin))throw new ApiError('origin',403);
    if(request.method==='OPTIONS')return respond(new Response(null,{status:204}));
    if(!env.LEADERBOARD_DB||!env.RATE_LIMIT_SALT)throw new ApiError('configuration',503);
    if(!url.pathname.startsWith('/v1/'))throw new ApiError('not_found',404);
    const db=env.LEADERBOARD_DB,ip=request.headers.get('CF-Connecting-IP')??'local';
    const ipKey=await digest(`${env.RATE_LIMIT_SALT}:${ip}`);
    await rateLimit(db,`ip:${ipKey}`,120,60,now);
    if(path.startsWith('/auth/'))await rateLimit(db,`auth:${ipKey}`,12,60,now);
    if(['POST','PATCH'].includes(request.method)&&(!origin||!allowed.includes(origin)))throw new ApiError('origin',403);
    const body=['POST','PATCH'].includes(request.method)?await jsonBody(request):null;
    const auth=await authRoute(path,request,env,now,body,fetcher);if(auth)return respond(auth);
    const startsPaused=['1','true'].includes(String(env.RANKED_STARTS_PAUSED??'').toLowerCase());
    if(path==='/config'&&request.method==='GET')return respond(Response.json({version:RANKED_VERSION,...currentBoard('normal'),provider:env.OAUTH_LABEL??'GitHub',...(startsPaused?{startsPaused:true}:{})}));
    if(path==='/boards/versions'&&request.method==='GET'){
      const rows=await statements(db,'SELECT DISTINCT board FROM leaderboard_best ORDER BY board LIMIT 100').all();
      return respond(Response.json({versions:rows.results.map(({board})=>{const [difficulty,catalogueRelease,rulesVersion,opponentPolicy,version]=JSON.parse(board);return {difficulty,catalogueRelease,rulesVersion,opponentPolicy,version};})}));
    }
    if(path==='/boards'&&request.method==='GET'){
      const identity={version:Number(url.searchParams.get('replay')??RANKED_VERSION),difficulty:url.searchParams.get('difficulty'),catalogueRelease:url.searchParams.get('catalogue'),rulesVersion:url.searchParams.get('rules'),opponentPolicy:url.searchParams.get('field')};
      if(!Number.isInteger(identity.version)||identity.version<1||identity.version>9999||!DIFFICULTIES.includes(identity.difficulty)||!['catalogueRelease','rulesVersion','opponentPolicy'].every(k=>identifier(identity[k])))throw new ApiError('board');
      const offset=Number(url.searchParams.get('offset')??0);if(!Number.isInteger(offset)||offset<0||offset>1000)throw new ApiError('board');
      const rows=await statements(db,`SELECT a.display_name AS displayName,b.run_id AS id,b.mp,b.wins AS wins,b.rank,b.sb,b.bp,b.completed_at AS completedAt,r.format
        FROM leaderboard_best b JOIN leaderboard_accounts a ON a.id=b.account_id JOIN leaderboard_runs r ON r.id=b.run_id
        WHERE b.board=? ORDER BY b.mp DESC,b.wins DESC,b.rank ASC,b.sb DESC,b.bp DESC,b.completed_at ASC,b.run_id ASC LIMIT 51 OFFSET ?`,boardKey(identity),offset).all();
      return respond(Response.json({identity,offset,entries:rows.results.slice(0,50),hasMore:rows.results.length>50}));
    }
    const account=await accountFor(request,env,now);
    if(path==='/me'&&request.method==='GET')return respond(Response.json({id:account.id,displayName:account.display_name}));
    if(path==='/me'&&request.method==='PATCH'){
      if(!validName(body?.displayName))throw new ApiError('display_name');
      await rateLimit(db,`name:${account.id}`,5,3600,now);
      await statements(db,'UPDATE leaderboard_accounts SET display_name=? WHERE id=?',body.displayName,account.id).run();
      return respond(Response.json({id:account.id,displayName:body.displayName}));
    }
    if(path==='/runs'&&request.method==='POST'){
      // Operators pause new runs before a version change so started runs can be submitted first.
      if(startsPaused)throw new ApiError('starts_paused',503);
      if(!DIFFICULTIES.includes(body?.difficulty)||!['swiss','round-robin'].includes(body?.format))throw new ApiError('run_request');
      const identity=currentBoard(body.difficulty);
      if(body.catalogueRelease!==identity.catalogueRelease||body.rulesVersion!==identity.rulesVersion||body.opponentPolicy!==identity.opponentPolicy)throw new ApiError('version_changed',409);
      await rateLimit(db,`start:${account.id}`,10,3600,now);
      const ticket={...identity,version:RANKED_VERSION,id:crypto.randomUUID(),seed:crypto.getRandomValues(new Uint32Array(1))[0],format:body.format};
      await statements(db,`INSERT INTO leaderboard_runs(id,account_id,seed,difficulty,format,catalogue_release,rules_version,opponent_policy,replay_version,issued_at)
        VALUES (?,?,?,?,?,?,?,?,?,?)`,ticket.id,account.id,ticket.seed,ticket.difficulty,ticket.format,ticket.catalogueRelease,ticket.rulesVersion,ticket.opponentPolicy,ticket.version,now).run();
      return respond(Response.json(ticket,{status:201}));
    }
    const match=path.match(/^\/runs\/([a-f0-9-]{36})(\/submissions)?$/);
    if(!match)throw new ApiError('not_found',404);
    const row=await statements(db,'SELECT * FROM leaderboard_runs WHERE id=? AND account_id=?',match[1],account.id).first();
    if(!row)throw new ApiError('not_found',404);
    if(!match[2]&&request.method==='GET')return respond(Response.json(result(row)));
    if(!match[2]||request.method!=='POST')throw new ApiError('not_found',404);
    if(row.status!=='issued')throw new ApiError('duplicate',409);
    if(row.catalogue_release!==CATALOGUE.release||row.rules_version!==RULES_VERSION||row.opponent_policy!==OPPONENT_POLICY||row.replay_version!==RANKED_VERSION)throw new ApiError('version_changed',409);
    await rateLimit(db,`submit:${account.id}`,20,3600,now);
    // A body that is not a decision list is a transport or client fault: reject it
    // without replaying and keep the run open. Well-formed decisions that fail the
    // replay remain terminal below.
    const actions=body?.actions;
    if(!Array.isArray(actions)||actions.length<1||actions.length>MAX_RANKED_ACTIONS||!actions.every(validRankedAction))throw new ApiError('submission');
    const start=performance.now();let replay;
    clearPlanningCaches();
    try{replay=replayRankedRun(ticketFor(row),actions);}catch{
      await statements(db,"UPDATE leaderboard_runs SET status='rejected' WHERE id=? AND status='issued'",row.id).run();throw new ApiError('invalid_replay',422);
    }finally{clearPlanningCaches();}
    const replayWallMs=performance.now()-start,completedAt=new Date(now*1000).toISOString();
    // Existing report arithmetic and tiebreaks: MP, wins, place, SB, BP, earlier tie.
    const rows=standings(replay.tournament),rank=rows.findIndex(team=>team.id==='YOU')+1;
    const {w,d,l,mp,bp,sb}=rows[rank-1],summary={w,d,l,mp,bp,sb},key=boardKey(ticketFor(row));

    const decisions=JSON.stringify(actions);
    const guardedBest=BEST_UPSERT_SQL.replace('VALUES (?,?,?,?,?,?,?,?,?)',
      "SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM leaderboard_runs WHERE id=? AND decisions=? AND status='accepted')");
    const written=await db.batch([
      statements(db,"UPDATE leaderboard_runs SET status='accepted',completed_at=?,mp=?,wins=?,rank=?,sb=?,bp=?,replay_wall_ms=?,decisions=? WHERE id=? AND status='issued'",completedAt,mp,w,rank,sb,bp,replayWallMs,decisions,row.id),
      statements(db,guardedBest,key,account.id,row.id,completedAt,mp,w,rank,sb,bp,row.id,decisions),
    ]);
    if(Number(written[0]?.meta?.changes??written[0]?.changes)!==1)throw new ApiError('duplicate',409);
    // An interrupted replay or failed publication leaves an issued run retryable. Only this
    // atomic compare-and-swap can publish a result, including concurrent calls.
    // Wall timing may be zero in Workers (clock advances on I/O). CPU must be
    // measured with runtime metrics/profiling; this log never labels wall as CPU.
    log(JSON.stringify({event:'ranked_replay',runId:row.id,decisions:actions.length,replayWallMs}));
    return respond(Response.json({id:row.id,status:'accepted',summary,rank}));
  }catch(error){
    const status=error instanceof ApiError?error.status:503,code=error instanceof ApiError?error.code:'unavailable';
    const retryAfter=status===429?Math.max(1,Math.ceil(error.retryAfter??60)):null;
    if(navigationRoute(path,request.method)){
      const redirect=authFailure(path,url,env,{code,retryAfter,returnTo:error?.returnTo});
      if(redirect)return respond(redirect);
    }
    const response=Response.json(retryAfter?{error:code,retryAfter}:{error:code},{status,headers:retryAfter?{'Retry-After':String(retryAfter)}:{}});
    return respond(response);
  }
}
