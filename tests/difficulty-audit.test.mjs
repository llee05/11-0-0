import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const run=workers=>JSON.parse(execFileSync(process.execPath,['scripts/audit-difficulties.mjs','--pool','10','--runs','1','--overall','1','--workers',String(workers),'--formats','round-robin','--difficulties','normal'],{cwd:root,encoding:'utf8',timeout:60000}));
test('the executable audit freezes its rules and yields identical reports across worker counts',()=>{
  const a=run(1),b=run(2);assert.deepEqual(a,b);
  assert.equal(a.table.length,1);assert.equal(a.table[0].format,'round-robin');assert.equal(a.table[0].difficulty,'normal');
  for(const cohort of ['exceptional','overall']){
    const row=a.table[0][cohort];assert.equal(row.n,1);assert.equal(row.wins.reduce((s,n)=>s+n,0),1);
    assert.equal(row.perfect,row.wins[11]);assert.equal(row.rate,row.perfect);assert.ok(row.interval95[0]>=-1e-15&&row.interval95[1]<=1+1e-15);
  }
  assert.equal(a.exceptionalIndices.length,1);assert.ok(a.exceptionalIndices[0]>=0&&a.exceptionalIndices[0]<10);
  assert.match(a.exceptionalAssignmentsHash,/^[a-f0-9]{64}$/);
  assert.ok(['engine.js','engine-match.js','engine-planning.js','engine-fixtures.js','tournament-difficulties.js','player-profile.js','traits.js'].every(name=>Object.hasOwn(a.hashes,name)));
});
