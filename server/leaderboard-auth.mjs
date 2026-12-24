// OAuth authorization code + PKCE, with opaque sessions and one-use handoff codes.
// No third-party cookies or credentials are required on the static site origin.
export class ApiError extends Error {
  constructor(code,status=400){super(code);this.code=code;this.status=status;}
}
export const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
export const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
export const challenge=async value=>btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
export const statements=(db,sql,...params)=>db.prepare(sql).bind(...params);
export const list=value=>String(value??'').split(',').map(s=>s.trim()).filter(Boolean);
export function endpoint(value){const url=new URL(value);if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))throw new ApiError('configuration',503);return url;}
export const validName=value=>typeof value==='string'&&value===value.trim()&&[...value].length>=1&&[...value].length<=30&&!/[\p{C}<>]/u.test(value);
const verifier=value=>typeof value==='string'&&/^[A-Za-z0-9._~-]{43,128}$/.test(value);
const clientState=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
export async function accountFor(request,env,now){
  const auth=request.headers.get('Authorization');
  if(!auth||!/^Bearer [a-f0-9]{64}$/.test(auth))throw new ApiError('sign_in',401);
  const hash=await digest(auth.slice(7));
  const account=await statements(env.LEADERBOARD_DB,`SELECT a.id,a.display_name FROM leaderboard_sessions s
    JOIN leaderboard_accounts a ON a.id=s.account_id WHERE s.hash=? AND s.expires_at>?`,hash,now).first();
  if(!account)throw new ApiError('sign_in',401);
  return account;
}
function config(env){
  if(!env.OAUTH_CLIENT_ID||!env.OAUTH_CLIENT_SECRET||!env.OAUTH_PROVIDER||!env.AUTH_CALLBACK_URL||!env.AUTH_RETURN_URLS)
    throw new ApiError('configuration',503);
  return {authorize:endpoint(env.OAUTH_AUTHORIZE_URL),exchange:endpoint(env.OAUTH_TOKEN_URL),profile:endpoint(env.OAUTH_USER_URL),callback:endpoint(env.AUTH_CALLBACK_URL).href};
}
// Sign-in routes are top-level navigations, not API calls. A failure returns the
// browser to an allowlisted application URL with a fixed error code in the
// fragment, instead of leaving it on a raw JSON page at the API origin.
export const navigationRoute=(path,method)=>method==='GET'&&['/auth/start','/auth/callback'].includes(path);
export function authFailure(path,url,env,error){
  const allowed=list(env.AUTH_RETURN_URLS),requested=path==='/auth/start'?url.searchParams.get('return_to'):error.returnTo;
  let target;try{target=endpoint(allowed.includes(requested)?requested:allowed[0]);}catch{return null;}
  target.hash=new URLSearchParams({leaderboard_error:error.code,...(error.retryAfter?{retry_after:String(error.retryAfter)}:{})}).toString();
  const headers={Location:target.href};
  if(path==='/auth/callback')headers['Set-Cookie']=`lb_oauth=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${url.protocol==='https:'?'; Secure':''}`;
  return new Response(null,{status:302,headers});
}
async function finishCallback(cfg,env,db,now,code,pending,url,fetcher){
  const exchange=await fetcher(cfg.exchange,{method:'POST',signal:AbortSignal.timeout(10000),headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({grant_type:'authorization_code',client_id:env.OAUTH_CLIENT_ID,client_secret:env.OAUTH_CLIENT_SECRET,
      code,redirect_uri:cfg.callback,code_verifier:pending.verifier})});
  if(!exchange.ok)throw new ApiError('auth_provider',502);
  const access=await exchange.json();if(typeof access.access_token!=='string'||access.access_token.length>4096)throw new ApiError('auth_provider',502);
  const profile=await fetcher(cfg.profile,{signal:AbortSignal.timeout(10000),headers:{Authorization:`Bearer ${access.access_token}`,Accept:'application/json','User-Agent':'11-0-0-leaderboard'}});
  if(!profile.ok)throw new ApiError('auth_provider',502);
  const person=await profile.json(),subject=person[env.OAUTH_SUBJECT_FIELD??'id'];
  if(!['string','number'].includes(typeof subject)||!String(subject)||String(subject).length>200)throw new ApiError('auth_provider',502);
  const name=person[env.OAUTH_NAME_FIELD??'login'];
  const account=await statements(db,`INSERT INTO leaderboard_accounts VALUES (?,?,?,?,?) ON CONFLICT(provider,subject)
    DO UPDATE SET subject=excluded.subject RETURNING id`,crypto.randomUUID(),env.OAUTH_PROVIDER,String(subject),validName(name)?name:'Player',now).first();
  const handoff=token();
  await statements(db,'INSERT INTO leaderboard_codes VALUES (?,?,?,?)',await digest(handoff),account.id,pending.client_challenge,now+60).run();
  const target=new URL(pending.return_to);target.hash=new URLSearchParams({leaderboard_login:handoff,state:pending.client_state}).toString();
  return new Response(null,{status:302,headers:{Location:target.href,'Set-Cookie':`lb_oauth=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${url.protocol==='https:'?'; Secure':''}`}});
}
export async function authRoute(path,request,env,now,body,fetcher=fetch){
  const db=env.LEADERBOARD_DB,url=new URL(request.url);
  if(path==='/auth/start'&&request.method==='GET'){
    const cfg=config(env),returnTo=url.searchParams.get('return_to'),clientChallenge=url.searchParams.get('challenge'),state=url.searchParams.get('state');
    if(!list(env.AUTH_RETURN_URLS).includes(returnTo)||!clientState(state)||!clientChallenge||!/^[A-Za-z0-9_-]{43}$/.test(clientChallenge))throw new ApiError('auth_request');
    endpoint(returnTo);
    const oauthState=token(),pkce=token();
    await statements(db,'INSERT INTO leaderboard_oauth VALUES (?,?,?,?,?,?)',await digest(oauthState),pkce,returnTo,clientChallenge,state,now+600).run();
    const target=cfg.authorize;target.search=new URLSearchParams({client_id:env.OAUTH_CLIENT_ID,redirect_uri:cfg.callback,
      response_type:'code',scope:env.OAUTH_SCOPE??'',state:oauthState,code_challenge:await challenge(pkce),code_challenge_method:'S256'}).toString();
    return new Response(null,{status:302,headers:{Location:target.href,'Set-Cookie':`lb_oauth=${oauthState}; HttpOnly; SameSite=Lax; Path=/; Max-Age=600${url.protocol==='https:'?'; Secure':''}`}});
  }
  if(path==='/auth/callback'&&request.method==='GET'){
    const cfg=config(env),state=url.searchParams.get('state'),code=url.searchParams.get('code');
    const cookie=request.headers.get('Cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith('lb_oauth='))?.slice(9);
    // A provider-reported refusal (for example, a cancelled sign-in) still needs the browser-bound state.
    const denied=clientState(state)&&cookie===state&&url.searchParams.has('error')&&!url.searchParams.has('code');
    if(!denied&&(!clientState(state)||cookie!==state||typeof code!=='string'||code.length>1024))throw new ApiError('auth_callback');
    const pending=await statements(db,'DELETE FROM leaderboard_oauth WHERE hash=? AND expires_at>? RETURNING *',await digest(state),now).first();
    if(!pending)throw new ApiError('auth_expired');
    try{
      if(denied)throw new ApiError('auth_denied');
      return await finishCallback(cfg,env,db,now,code,pending,url,fetcher);
    }catch(error){
      // Timeouts, network errors and storage failures leave the person able to retry.
      const failure=error instanceof ApiError?error:new ApiError('unavailable',503);
      failure.returnTo=pending.return_to;throw failure;
    }
  }
  if(path==='/auth/exchange'&&request.method==='POST'){
    if(!body||!clientState(body.code)||!verifier(body.verifier))throw new ApiError('auth_request');
    const pending=await statements(db,'DELETE FROM leaderboard_codes WHERE hash=? AND client_challenge=? AND expires_at>? RETURNING account_id',await digest(body.code),await challenge(body.verifier),now).first();
    if(!pending)throw new ApiError('auth_expired');
    const session=token();
    await statements(db,'INSERT INTO leaderboard_sessions VALUES (?,?,?)',await digest(session),pending.account_id,now+7*86400).run();
    return Response.json({token:session,expiresAt:now+7*86400});
  }
  if(path==='/auth/logout'&&request.method==='POST'){
    await accountFor(request,env,now);
    await statements(db,'DELETE FROM leaderboard_sessions WHERE hash=?',await digest(request.headers.get('Authorization').slice(7))).run();
    return Response.json({ok:true});
  }
  return null;
}
