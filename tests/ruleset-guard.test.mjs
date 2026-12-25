// Seeded outcomes, ranked transcripts and storage formats are tied to the replay
// identity. See docs/release-pass-plan.md for the versioning rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import {configureCatalogue} from '../dist/engine.js';
import {leaderboardFetch,boardKey} from '../server/leaderboard.mjs';
import {digest as sessionDigest,token} from '../server/leaderboard-auth.mjs';
import {readFixture,replayIdentity,storageFormats,sameIdentity,captureQuickSim,replayTranscript,nextFixture,GUARD_FIELDS,digest}
  from '../scripts/ruleset-guard.mjs';
import {replayRankedRun} from '../dist/ranked-run.js';

const database=openDatabase(':memory:');configureCatalogue(await readCatalogue(database));
const sqlite=database.sqlite,fixture=readFixture(),now=1798070400,origin='http://localhost:4174';
const prepare=sql=>({bind(...params){return {async first(){return sqlite.prepare(sql).get(...params)??null;},
  async run(){return sqlite.prepare(sql).run(...params);},async all(){return {results:sqlite.prepare(sql).all(...params)};}};}});
const db={prepare,async batch(queries){sqlite.exec('BEGIN');try{const results=[];for(const query of queries)results.push(await query.run());
  sqlite.exec('COMMIT');return results;}catch(error){sqlite.exec('ROLLBACK');throw error;}}};
const env={LEADERBOARD_DB:db,RATE_LIMIT_SALT:'test-only',ALLOWED_ORIGINS:origin};
const session=token();
sqlite.prepare('INSERT INTO leaderboard_accounts VALUES (?,?,?,?,?)').run('guard','test','1','Guard',now);
sqlite.prepare('INSERT INTO leaderboard_sessions VALUES (?,?,?)').run(await sessionDigest(session),'guard',now+3600);
const issue=ticket=>sqlite.prepare(`INSERT INTO leaderboard_runs(id,account_id,seed,difficulty,format,catalogue_release,rules_version,
  opponent_policy,replay_version,issued_at) VALUES (?,?,?,?,?,?,?,?,?,?)`).run(ticket.id,'guard',ticket.seed,ticket.difficulty,
  ticket.format,ticket.catalogueRelease,ticket.rulesVersion,ticket.opponentPolicy,ticket.version,now);
const submit=(ticket,actions)=>leaderboardFetch(new Request(`https://guard.test/v1/runs/${ticket.id}/submissions`,{method:'POST',
  headers:{Origin:origin,Authorization:`Bearer ${session}`,'Content-Type':'application/json'},body:JSON.stringify({actions})}),env,{now,log:()=>{}});
const board=identity=>leaderboardFetch(new Request(`https://guard.test/v1/boards?${new URLSearchParams({difficulty:identity.difficulty,
  catalogue:identity.catalogueRelease,rules:identity.rulesVersion,field:identity.opponentPolicy,replay:String(identity.version)})}`),env,{now});
const bump='Seeded outcomes or formats changed. Bump the affected version, then run node scripts/ruleset-guard.mjs --write.';

test('the replay identity and storage formats match the recorded guard',()=>{
  assert.deepEqual(replayIdentity(),fixture.current.identity,bump);
  assert.deepEqual(storageFormats(),fixture.current.formats,bump);
  assert.deepEqual(fixture.current.quickSims.map(({difficulty,format})=>({difficulty,format})),GUARD_FIELDS);
  assert.ok(fixture.retired.every(entry=>!sameIdentity(entry.identity,fixture.current.identity)));
});
test('seeded Quick Sim tournaments reproduce under the current identity',()=>{
  GUARD_FIELDS.forEach((field,index)=>assert.deepEqual(captureQuickSim(field,index),fixture.current.quickSims[index],
    `${field.difficulty} ${field.format}: ${bump}`));
});
test('recorded ranked transcripts replay to their recorded reports',()=>{
  for(const entry of fixture.current.ranked){
    const {ticket,actions,difficulty,format,...expected}=entry;
    assert.deepEqual(replayTranscript(entry),expected,`${difficulty} ${format}: ${bump}`);
  }
});
test('the server accepts current transcripts with the recorded score',async()=>{
  // One transcript per format keeps the suite short; the client replay covers all six.
  for(const entry of GUARD_FIELDS.map((field,index)=>fixture.current.ranked[index]).filter(e=>e.difficulty==='master')){
    issue(entry.ticket);
    const response=await submit(entry.ticket,entry.actions);
    assert.equal(response.status,200,await response.clone().text());
    const body=await response.json();
    assert.deepEqual(body.summary,entry.summary);assert.equal(body.rank,entry.rank);
  }
});
test('retired identities stay browsable and are rejected cleanly, never rescored',async()=>{
  // A synthetic retired identity exercises the rule before any real bump exists.
  const sample=fixture.current.ranked[0];
  const retired=[...fixture.retired,{identity:{...fixture.current.identity,rulesVersion:`${fixture.current.identity.rulesVersion}-retired`},
    ranked:[{...sample,ticket:{...sample.ticket,id:'00000000-0000-4000-8000-0000000000ff',rulesVersion:`${sample.ticket.rulesVersion}-retired`}}]}];
  for(const entry of retired)for(const transcript of entry.ranked){
    assert.throws(()=>replayRankedRun(transcript.ticket,transcript.actions),/Invalid ranked run/);
    if(sqlite.prepare('SELECT 1 FROM leaderboard_runs WHERE id=?').get(transcript.ticket.id))continue;
    issue(transcript.ticket);
    const response=await submit(transcript.ticket,transcript.actions);
    assert.equal(response.status,409);assert.deepEqual(await response.json(),{error:'version_changed'});
    assert.equal(sqlite.prepare('SELECT status FROM leaderboard_runs WHERE id=?').get(transcript.ticket.id).status,'issued');
    const browsed=await board(transcript.ticket);assert.equal(browsed.status,200);
    assert.equal((await browsed.json()).identity.rulesVersion,transcript.ticket.rulesVersion);
    assert.equal(sqlite.prepare('SELECT count(*) AS n FROM leaderboard_best WHERE board=?').get(boardKey(transcript.ticket)).n,0);
  }
});
test('writing the guard needs a changed identity and keeps replaced identities',()=>{
  const current=fixture.current,changed={...current,quickSims:[{...current.quickSims[0],rank:99},...current.quickSims.slice(1)]};
  assert.throws(()=>nextFixture(fixture,changed),/Bump the affected ruleset/);
  assert.deepEqual(nextFixture(fixture,current),fixture);
  const formats={...current,formats:{...current.formats,saveVersion:current.formats.saveVersion+1}};
  assert.deepEqual(nextFixture(fixture,formats).current.formats,formats.formats);
  const bumped={...changed,identity:{...current.identity,rulesVersion:'next-rules'}},next=nextFixture(fixture,bumped);
  assert.deepEqual(next.current,bumped);
  assert.deepEqual(next.retired.at(-1),{identity:current.identity,formats:current.formats,ranked:current.ranked});
  assert.equal(nextFixture(next,{...current,quickSims:current.quickSims}).retired.length,next.retired.length,
    'restoring an earlier identity retires the replacement without duplicating entries');
  assert.equal(digest({a:0.1+0.2}),digest({a:0.3}));
});
