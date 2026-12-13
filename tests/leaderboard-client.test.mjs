import test from 'node:test';
import assert from 'node:assert/strict';
import {createLeaderboardClient,leaderboardURL} from '../dist/leaderboard-client.js';
const memory=()=>{const data=new Map();return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key),data};};
test('optional API configuration preserves root/subpath return URLs and rejects unsafe bases',async()=>{
  assert.equal(leaderboardURL(''),null);assert.equal(leaderboardURL('http://localhost:8787/'),'http://localhost:8787');
  for(const url of ['http://remote.example','https://user:pass@example.com','https://example.com/?token=1','https://example.com/path'])assert.throws(()=>leaderboardURL(url));
  let calls=0;const disabled=createLeaderboardClient({storage:memory(),fetcher:async()=>{calls++;}});
  await assert.rejects(disabled.config(),error=>error.code==='unconfigured');assert.equal(calls,0);
  const client=createLeaderboardClient({baseURL:'https://example.workers.dev',storage:memory()});
  for(const path of ['/','/11-0-0/','/11-0-0/index.html']){
    const url=new URL(await client.signInURL(`https://owner.github.io${path}?view=a#old`));
    assert.equal(url.searchParams.get('return_to'),`https://owner.github.io${path}`);assert.equal(url.searchParams.get('challenge').length,43);
  }
});
test('sign-in handoff binds the initiating tab, exchanges once and keeps tokens scoped to the API',async()=>{
  const storage=memory(),now=()=>1800000000000;let calls=0;
  const client=createLeaderboardClient({baseURL:'https://example.workers.dev',storage,now,fetcher:async(url,options)=>{
    calls++;assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');
    if(url.endsWith('/auth/exchange')){assert.equal(JSON.parse(options.body).verifier.length,64);return Response.json({token:'a'.repeat(64),expiresAt:1800003600});}
    assert.equal(options.headers.Authorization,`Bearer ${'a'.repeat(64)}`);return Response.json({id:'123',displayName:'Player'});
  }});
  const login=new URL(await client.signInURL('https://owner.github.io/11-0-0/')),state=login.searchParams.get('state'),code='b'.repeat(64);
  await assert.rejects(client.finishSignIn(`https://owner.github.io/11-0-0/#leaderboard_login=${code}&state=wrong`),error=>error.code==='auth_request');assert.equal(calls,0);
  assert.equal(await client.finishSignIn(`https://owner.github.io/11-0-0/#leaderboard_login=${code}&state=${state}`),true);
  assert.equal((await client.account()).displayName,'Player');assert.equal(client.session().token,'a'.repeat(64));
  const other=createLeaderboardClient({baseURL:'https://other.workers.dev',storage,now});assert.equal(other.session(),null);
  await assert.rejects(client.finishSignIn(`https://owner.github.io/#leaderboard_login=${code}&state=${state}`));
  await client.signOut();assert.equal(client.session(),null);assert.equal(storage.data.has('11-0-0:save:v4'),false);
});
test('network/auth failures preserve local records and cannot send an unsigned ranked request',async()=>{
  const storage=memory();storage.setItem('11-0-0:save:v4','local game');storage.setItem('11-0-0:career:v2','local records');
  let calls=0;const client=createLeaderboardClient({baseURL:'https://example.workers.dev',storage,fetcher:async()=>{calls++;throw new Error('offline');}});
  await assert.rejects(client.start({},'swiss'),error=>error.code==='sign_in');assert.equal(calls,0);
  await assert.rejects(client.config(),error=>error.code==='unavailable');
  assert.equal(storage.getItem('11-0-0:save:v4'),'local game');assert.equal(storage.getItem('11-0-0:career:v2'),'local records');
});
