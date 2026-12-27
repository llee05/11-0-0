// Leaderboard availability and submission feedback in the dialog, with a fake
// DOM and API. No browser, account or remote service is involved.
import test from 'node:test';
import assert from 'node:assert/strict';
import {copy} from '../dist/content.js';
import {ui} from '../dist/app-state.js';
import {CATALOGUE,RULES_VERSION} from '../dist/engine.js';
import {OPPONENT_POLICY} from '../dist/tournament-difficulties.js';
import {RANKED_VERSION} from '../dist/ranked-protocol.js';
import {leaderboardView,leaderboardEvent,initializeLeaderboard,errorText} from '../dist/app-leaderboard.js';
import {loadCatalogue} from '../scripts/ruleset-guard.mjs';

const c=copy.leaderboard,base='https://example.workers.dev';
const element=(extra={})=>({innerHTML:'',textContent:'',disabled:false,focus(){},classList:{add(){},remove(){},toggle(){}},...extra});
const dialog=element({open:false,showModal(){this.open=true;},close(){this.open=false;}});
const content=element(),toast=element(),body=element();
const nodes={'#dialog':dialog,'#dialog-content':body,'#dialog .dialog-close':element(),'#leaderboard-content':content,'#toast':toast,
  'meta[name="leaderboard-api"]':{content:base}};
const session={token:'a'.repeat(64),expiresAt:4102444800};
const storage=new Map([[`11-0-0:leaderboard:${base}`,JSON.stringify(session)]]);
const network={online:true};
let routes={};
const replies=[];
const globals={
  document:{querySelector:selector=>nodes[selector]??null,activeElement:null},
  navigator:{get onLine(){return network.online;}},
  sessionStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
  location:{hash:'',pathname:'/11-0-0/',search:'',href:'https://owner.github.io/11-0-0/'},
  history:{replaceState(){}},
  fetch:async(url,options)=>{
    const path=new URL(url).pathname.replace(/^\/v1/,'');
    replies.push(`${options.method} ${path}`);
    const route=routes[`${options.method} ${path}`]??routes[`${options.method} ${path.replace(/[a-f0-9-]{36}/,':id')}`];
    if(!route)throw new Error(`unexpected ${options.method} ${path}`);
    return route(options);
  },
};
for(const [key,value] of Object.entries(globals))Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});

await loadCatalogue();
const identity={catalogueRelease:CATALOGUE.release,rulesVersion:RULES_VERSION,opponentPolicy:OPPONENT_POLICY,version:RANKED_VERSION};
const ticket={...identity,id:'12345678-1234-4000-8000-123456789012',seed:42,difficulty:'normal',format:'swiss'};
const row=(i)=>({displayName:`Player ${i}`,id:`run-${i}`,mp:20,wins:9,rank:1,sb:300.5,bp:30,completedAt:'2026-12-24T00:00:00Z',format:i%2?'swiss':'round-robin'});
const json=(value,status=200,headers={})=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json',...headers}});
const healthy=(entries=[row(1)],hasMore=false)=>({
  'GET /config':()=>json({...identity,difficulty:'normal',provider:'GitHub'}),
  'GET /boards/versions':()=>json({versions:[]}),
  'GET /me':()=>json({id:'account',displayName:'Captain'}),
  'GET /boards':()=>json({identity:{...identity,difficulty:'normal'},offset:0,entries,hasMore}),
  'GET /runs/:id':()=>json({id:ticket.id,status:'issued',summary:null,rank:null}),
});
const open=async state=>{ui.state=state;dialog.open=false;await leaderboardView();return content.innerHTML;};
const results={phase:'results',difficulty:'normal',ranked:{...ticket,actions:[{type:'start'}]}};

test('every error code the client can show has copy, and unknown codes fall back safely',()=>{
  for(const code of Object.keys(c.errors))assert.equal(errorText({code}),c.errors[code]);
  for(const code of ['constructor','__proto__','toString',undefined,42])assert.equal(errorText({code}),c.errors.unavailable);
  assert.equal(errorText({code:'rate_limit',retryAfter:30}),c.rateLimitWait(30));
  assert.match(errorText({code:'rate_limit',retryAfter:3600}),/about 60 minutes/);
  assert.equal(errorText({code:'rate_limit'}),c.errors.rate_limit);
});

test('a single page of rankings shows no paging controls; more pages keep both, with Previous disabled',async()=>{
  routes=healthy();
  let html=await open({phase:'draft',difficulty:'normal'});
  assert.match(html,/Player 1/);assert.doesNotMatch(html,/leaderboard-previous|leaderboard-next/);
  assert.match(html,new RegExp(c.pageRange(1,1)));
  assert.match(html,/class="leaderboard-row-format">Modern Swiss/,'phones show the format under the name');
  routes=healthy(Array.from({length:50},(_,i)=>row(i+1)),true);
  html=await open({phase:'draft',difficulty:'normal'});
  assert.match(html,/data-action="leaderboard-previous" disabled/);assert.match(html,/data-action="leaderboard-next" >/);
});

test('rate limits show the server’s wait and offline browsers do not send requests',async()=>{
  routes={...healthy(),'GET /boards':()=>json({error:'rate_limit',retryAfter:120},429,{'Retry-After':'120'})};
  assert.match(await open({phase:'draft',difficulty:'normal'}),new RegExp(c.rateLimitWait(120)));
  network.online=false;replies.length=0;
  assert.match(await open({phase:'draft',difficulty:'normal'}),new RegExp(c.errors.offline.slice(0,30)));
  assert.equal(replies.length,0);network.online=true;
  // An unreachable configuration is not a version change.
  routes={...healthy(),'GET /config':()=>json({error:'configuration'},503)};
  const html=await open({phase:'draft',difficulty:'normal'});
  assert.ok(html.includes(c.errors.configuration));assert.ok(!html.includes(c.errors.version_changed));
});

test('a local ranked run under a retired identity explains why it cannot be submitted',async()=>{
  routes={...healthy(),'GET /config':()=>json({...identity,rulesVersion:'next-rules',difficulty:'normal',provider:'GitHub'})};
  const html=await open(results);
  assert.match(html,new RegExp(c.errors.retired.slice(0,40)));
  assert.doesNotMatch(html,/data-action="leaderboard-submit"/);
  assert.match(html,/data-action="leaderboard-start" disabled/);assert.ok(html.includes(c.reload));
});

test('paused ranked starts are explained and cannot be started',async()=>{
  routes={...healthy(),'GET /config':()=>json({...identity,difficulty:'normal',provider:'GitHub',startsPaused:true})};
  const html=await open({phase:'draft',difficulty:'normal'});
  assert.ok(html.includes(c.errors.starts_paused));assert.match(html,/data-action="leaderboard-start" disabled/);
});
test('a lost submission response becomes a check that reports the accepted result once',async()=>{
  let submissions=0;
  routes={...healthy(),'POST /runs/:id/submissions':()=>{submissions++;if(submissions===1)throw new TypeError('network');
    return json({error:'duplicate'},409);},
  'GET /runs/:id':()=>json({id:ticket.id,status:submissions?'accepted':'issued',summary:{mp:18,w:8,sb:300,bp:28},rank:3})};
  await open(results);
  await leaderboardEvent('leaderboard-submit');
  assert.match(content.innerHTML,new RegExp(c.uncertain.slice(0,30)));assert.match(content.innerHTML,new RegExp(c.check));
  await leaderboardEvent('leaderboard-submit');
  assert.equal(submissions,1);
  assert.ok(content.innerHTML.includes(c.accepted(18,3)));
  assert.match(content.innerHTML,new RegExp(`disabled>${c.submitted}`));
});

test('an interrupted submission still marked issued retries with the saved actions',async()=>{
  const ranked={...results.ranked,id:'52345678-1234-4000-8000-123456789012'};
  const submitted=[];
  routes={...healthy(),'POST /runs/:id/submissions':options=>{
    submitted.push(JSON.parse(options.body).actions);
    if(submitted.length===1)throw new TypeError('interrupted');
    return json({id:ranked.id,status:'accepted',summary:{mp:16},rank:4});
  }};
  await open({...results,ranked});
  await leaderboardEvent('leaderboard-submit');
  replies.length=0;
  await leaderboardEvent('leaderboard-submit');
  assert.deepEqual(replies,[`GET /runs/${ranked.id}`,`POST /runs/${ranked.id}/submissions`,'GET /boards']);
  assert.deepEqual(submitted,[ranked.actions,ranked.actions]);
  assert.ok(content.innerHTML.includes(c.accepted(16,4)));
});

test('rejected and retired submissions keep the local game and say so',async()=>{
  routes={...healthy(),'POST /runs/:id/submissions':()=>json({error:'invalid_replay'},422)};
  await open({...results,ranked:{...results.ranked,id:'22345678-1234-4000-8000-123456789012'}});
  await leaderboardEvent('leaderboard-submit');
  assert.ok(content.innerHTML.includes(c.errors.invalid_replay));assert.match(content.innerHTML,/data-action="leaderboard-submit" disabled/);
  routes={...healthy(),'POST /runs/:id/submissions':()=>json({error:'duplicate'},409),
    'GET /runs/:id':()=>json({id:ticket.id,status:'rejected',summary:null,rank:null})};
  await open({...results,ranked:{...results.ranked,id:'32345678-1234-4000-8000-123456789012'}});
  assert.ok(content.innerHTML.includes(c.errors.rejected),'the status check on opening reports an earlier rejection');
  routes={...healthy(),'POST /runs/:id/submissions':()=>json({error:'version_changed'},409)};
  await open({...results,ranked:{...results.ranked,id:'42345678-1234-4000-8000-123456789012'}});
  await leaderboardEvent('leaderboard-submit');
  assert.ok(content.innerHTML.includes(c.errors.retired));
});

test('sign-in failures returned by the server show fixed copy and open the rankings',async()=>{
  routes=healthy();
  for(const [hash,message] of [['#leaderboard_error=auth_denied',c.errors.auth_denied],
    ['#leaderboard_error=rate_limit&retry_after=45',c.rateLimitWait(45)],['#leaderboard_error=%3Cimg%3E',c.errors.unavailable]]){
    location.hash=hash;dialog.open=false;toast.textContent='';
    await initializeLeaderboard();
    assert.equal(toast.textContent,message);assert.equal(dialog.open,true);
  }
  location.hash='';
});
