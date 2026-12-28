// In-process diagnostics only. Run from a clean tree on the same machine and
// Node version before and after. Browser and workerd costs are separate.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {loadavg} from 'node:os';
import {fileURLToPath} from 'node:url';
import {configureCatalogue, initialState, quickSim, restoreSave} from '../dist/engine.js';
import {replayRankedRun} from '../dist/ranked-run.js';
import {snapshotRun} from '../dist/run-history.js';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import {COMPLETED_AT, GUARD_FIELDS, quickSimSeed, readFixture, replayIdentity} from './ruleset-guard.mjs';

const sha = raw => createHash('sha256').update(raw).digest('hex');
export function saveSize(game) {
  const raw = JSON.stringify(game);
  const boards = game.tournament.rounds.flat(1).flatMap(match => match.boards);
  const boardCharacters = boards.reduce((sum, board) => sum + JSON.stringify(board).length, 0);
  return {characters: raw.length, bytes: Buffer.byteLength(raw), boards: boards.length, boardCharacters,
    reportCharacters: JSON.stringify(snapshotRun(game, COMPLETED_AT)).length, sha256: sha(raw)};
}

function measure(samples, name, fn) {
  const cpu = process.cpuUsage(), start = performance.now();
  const result = fn();
  const wallMs = performance.now() - start, {user, system} = process.cpuUsage(cpu);
  samples[name] = {wallMs, cpuMs: (user + system) / 1000};
  return result;
}

export function benchmark(catalogue, repeats = 5) {
  const {current} = readFixture(), loadBefore = loadavg();
  configureCatalogue(catalogue);
  assert.deepEqual(replayIdentity(), current.identity, 'Guard must match this release');
  const fields = GUARD_FIELDS.map((field, index) => ({...field, seed: quickSimSeed(index), samples: []}));
  // One warm-up pass, then interleave all six fields. Reconfiguring outside
  // each timed run discards field and planning caches, keeping the JIT warm.
  for (let pass = 0; pass <= repeats; pass++) {
    for (const [index, field] of fields.entries()) {
      const {format, difficulty, seed} = field, samples = {};
      configureCatalogue(catalogue);
      const draft = {...initialState(), difficulty, ...(format === 'swiss' ? {} : {format})};
      const game = measure(samples, 'quickSim', () => quickSim(draft, seed));
      const raw = measure(samples, 'stringify', () => JSON.stringify(game));
      const parsed = measure(samples, 'parse', () => JSON.parse(raw));
      configureCatalogue(catalogue);
      const restored = measure(samples, 'restore', () => restoreSave(parsed));
      assert.equal(sha(JSON.stringify(restored)), sha(raw), 'Restored game changed');
      const {ticket, actions, summary} = current.ranked[index];
      assert.equal(ticket.difficulty, difficulty);
      assert.equal(ticket.format, format);
      configureCatalogue(catalogue);
      const replay = measure(samples, 'rankedReplay', () => replayRankedRun(ticket, actions));
      assert.deepEqual(snapshotRun(replay, COMPLETED_AT).summary, summary);
      if (pass === 0) {
        field.save = saveSize(game);
        field.rankedSeed = ticket.seed;
        field.rankedSha256 = sha(JSON.stringify(replay));
      } else {
        assert.equal(sha(raw), field.save.sha256);
        assert.equal(sha(JSON.stringify(replay)), field.rankedSha256);
        field.samples.push(samples);
      }
    }
  }
  return {node: process.version, v8: process.versions.v8, identity: current.identity,
    loadBefore, loadAfter: loadavg(), repeats, fields};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = openDatabase(':memory:');
  let catalogue;
  try { catalogue = await readCatalogue(db); } finally { db.close(); }
  console.log(JSON.stringify(benchmark(catalogue), null, 2));
}
