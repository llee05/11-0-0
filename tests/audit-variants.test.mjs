import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {digest} from './refactor-scenarios.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const expected = JSON.parse(readFileSync(new URL('./audit-variants-fixtures.json', import.meta.url)));
test('balance audit snapshots runnable baseline and paired variants with unchanged measurements', () => {
  const directory = mkdtempSync(join(tmpdir(), '11-0-0-audit-test-'));
  try {
    const output = join(directory, 'audit.json');
    execFileSync(process.execPath, ['scripts/audit-balance.mjs', '--runs', '2', '--workers', '1',
      '--baseline-ref', 'd3af241', '--cohorts', '2800', '--include-samples', '--output', output],
    {cwd: root, stdio: 'pipe', timeout: 180000});
    const report = JSON.parse(readFileSync(output));
    assert.equal(report.metadata.totalTournaments, 6);
    assert.deepEqual(report.metadata.variants.map(v => [v.name, v.eloScale, v.teamCount]),
      [['baseline', 320, 50], ['profiles', 400, 50], ['steeper', 320, 50]]);
    for (const variant of report.metadata.variants) {
      assert.ok(Object.hasOwn(variant.hashes, 'engine.js'));
      assert.ok(Object.values(variant.hashes).every(hash => /^[a-f0-9]{64}$/.test(hash)));
    }
    for (const name of Object.keys(expected)) assert.equal(digest(report[name]), expected[name], name);
  } finally {rmSync(directory, {recursive: true, force: true});}
});
