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

test('opposition audit scores a board-point win, a tied match and full Sonneborn–Berger', async () => {
  const {scoreTable} = await import('../scripts/audit-opposition.mjs');
  const teams = ['A', 'B', 'C', 'D'].map((id, i) => ({id, seedingRating: 2600 + i}));
  const match = (a, b, scores) => ({a, b, boards: scores.map(score => ({score}))});
  const rounds = [
    [match('A', 'B', [1, 1, 0.5, 0]), match('C', 'D', [1, 1, 0, 0])],
    [match('A', 'C', [1, 0.5, 0.5, 0]), match('B', 'D', [0, 0, 0, 0])],
  ];
  // A and D both finish on 3 MP. Against C (2 MP) they each scored
  // two boards. B has 0 MP, so D's extra board points decide the tie.
  const rows = scoreTable(teams, rounds);
  assert.deepEqual(rows.map(({id, mp, sb, bp}) => [id, mp, sb, bp]), [
    ['D', 3, 4, 6], ['A', 3, 4, 4.5], ['C', 2, 12, 4], ['B', 0, 4.5, 1.5],
  ]);
  const drawn = scoreTable([...teams, {id: 'E', seedingRating: 2603}], []);
  assert.deepEqual(drawn.map(row => row.id), ['D', 'E', 'C', 'B', 'A']);
});

test('played-field audit accounts for all eleven starts, rests and neutral choices in each field', async () => {
  const {audit} = await import('../scripts/audit-opposition.mjs');
  const result = await audit(0, 1, 1);
  assert.equal(result.rows.length, 6);
  for (const row of result.rows) {
    const opponents = row.format === 'swiss' ? 49 : 11;
    assert.equal(row.teams, opponents);
    assert.equal(row.fifthStarts.reduce((sum, teams) => sum + teams, 0), opponents);
    assert.equal(row.ai.decisions, opponents * 11);
    assert.equal(row.user.decisions, 11);
    assert.ok(row.finalFatigue.every(penalty => penalty >= 0 && penalty <= 38 * opponents));
    for (const side of [row.ai, row.user]) {
      assert.ok(side.chosenExpectedMP >= 0 && side.chosenExpectedMP <= 2 * side.decisions);
      assert.ok(side.belowImmediateBest <= side.decisions - side.decisions / 11);
    }
  }
});
