// Optional cross-origin API client. Session storage holds auth, never game data.
const opaque=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
const pkce=async value=>btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
export class LeaderboardError extends Error {
  constructor(code,status=0){super(code);this.code=code;this.status=status;}
}
export function leaderboardURL(value){
  if(!value)return null;
  const url=new URL(value);
  if((url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw new LeaderboardError('configuration');
  return url.origin;
}
export function createLeaderboardClient({baseURL='',storage,fetcher=fetch,now=()=>Date.now()}={}){
  const base=leaderboardURL(baseURL),key=`11-0-0:leaderboard:${base}`,pendingKey=`${key}:pending`;
  const session=()=>{
    try{const saved=JSON.parse(storage.getItem(key));if(saved&&/^[a-f0-9]{64}$/.test(saved.token)&&saved.expiresAt*1000>now())return saved;}catch{}
    return null;
  };
  const request=async(path,{method='GET',body,authenticated=false}={})=>{
    if(!base)throw new LeaderboardError('unconfigured');
    const auth=authenticated?session():null;if(authenticated&&!auth)throw new LeaderboardError('sign_in',401);
    let response;
    try{response=await fetcher(`${base}/v1${path}`,{method,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
      headers:{...(auth?{Authorization:`Bearer ${auth.token}`} : {}),...(body===undefined?{}:{'Content-Type':'application/json'})},
      ...(body===undefined?{}:{body:JSON.stringify(body)})});}catch{throw new LeaderboardError('unavailable');}
    let value;try{value=await response.json();}catch{throw new LeaderboardError('unavailable',response.status);}
    if(!response.ok){if(response.status===401)storage.removeItem(key);throw new LeaderboardError(value.error??'unavailable',response.status);}
    return value;
  };
  return {
    configured:!!base,session,
    config:()=>request('/config'),
    versions:()=>request('/boards/versions'),
    account:()=>request('/me',{authenticated:true}),
    rename:displayName=>request('/me',{method:'PATCH',body:{displayName},authenticated:true}),
    board:(identity,offset=0)=>request(`/boards?${new URLSearchParams({difficulty:identity.difficulty,catalogue:identity.catalogueRelease,
      rules:identity.rulesVersion,field:identity.opponentPolicy,replay:String(identity.version??1),offset:String(offset)})}`),
    start:(identity,format)=>request('/runs',{method:'POST',body:{...identity,format},authenticated:true}),
    status:id=>request(`/runs/${encodeURIComponent(id)}`,{authenticated:true}),
    submit:ranked=>request(`/runs/${encodeURIComponent(ranked.id)}/submissions`,{method:'POST',body:{actions:ranked.actions},authenticated:true}),
    async signInURL(returnTo){
      if(!base)throw new LeaderboardError('unconfigured');
      const target=new URL(returnTo);target.hash='';target.search='';
      const state=opaque(),verifier=opaque();
      try{storage.setItem(pendingKey,JSON.stringify({state,verifier,createdAt:now()}));}catch{throw new LeaderboardError('auth_storage');}
      return `${base}/v1/auth/start?${new URLSearchParams({return_to:target.href,state,challenge:await pkce(verifier)})}`;
    },
    async finishSignIn(url){
      const params=new URLSearchParams(new URL(url).hash.slice(1));if(!params.has('leaderboard_login'))return false;
      let pending;try{pending=JSON.parse(storage.getItem(pendingKey));}catch{}
      if(!pending||params.getAll('state').length!==1||params.getAll('leaderboard_login').length!==1||
        params.get('state')!==pending.state||now()-pending.createdAt>600000||!/^[a-f0-9]{64}$/.test(params.get('leaderboard_login')))throw new LeaderboardError('auth_request');
      try{
        const value=await request('/auth/exchange',{method:'POST',body:{code:params.get('leaderboard_login'),verifier:pending.verifier}});
        if(!/^[a-f0-9]{64}$/.test(value.token)||!Number.isFinite(value.expiresAt)||value.expiresAt*1000<=now())throw new LeaderboardError('auth_request');
        try{storage.setItem(key,JSON.stringify(value));}catch{throw new LeaderboardError('auth_storage');}
        return true;
      }finally{storage.removeItem(pendingKey);}
    },
    async signOut(){try{if(session())await request('/auth/logout',{method:'POST',body:{},authenticated:true});}finally{storage.removeItem(key);}},
  };
}
