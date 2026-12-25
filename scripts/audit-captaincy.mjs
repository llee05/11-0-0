// Paired, read-only captaincy experiment. All decisions use neutral daily
// performance and visible opponents; no future results or random rolls are read.
import {parseArgs} from 'node:util';
import {readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, dirname} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {Worker, isMainThread, parentPort, workerData} from 'node:worker_threads';
import {snapshotModules} from './audit-modules.mjs';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';

export const POLICIES = ['quick', 'boards', 'greedy', 'fixed'];
export function permutations(ids) {
  return ids.length === 0 ? [[]] : ids.flatMap((id, i) =>
    permutations(ids.filter((_, j) => j !== i)).map(tail => [id, ...tail]));
}
export function captainLineup(engine, t, policy) {
  if (policy === 'quick') return engine.applyRecommendedLineup(t);
  // Boards keeps Quick Sim's recovery-aware reserve policy. Greedy considers
  // all 120 lineups for this match alone. Fixed never rests the starting four.
  const planned = policy === 'boards' ? engine.applyRecommendedLineup(t) : t;
  const own = planned.teams.find(team => team.id === 'YOU');
  const teams = engine.previewTeams(planned);
  const fixture = engine.roundFixtures(planned).find(m => m.a === 'YOU' || m.b === 'YOU');
  const side = fixture.a === 'YOU' ? 'a' : 'b';
  const opponent = teams.find(team => team.id === (side === 'a' ? fixture.b : fixture.a));
  const matchup = {opponent, boards: fixture.boards, side};
  const options = policy === 'greedy' ? permutations(planned.squad) :
    permutations(planned.squad.slice(0, 4)).map(order => [...order, planned.squad[4]]);
  let best = planned.squad, bestScore = engine.lineupExpectation(own, best, matchup);
  for (const lineup of options) {
    const score = engine.lineupExpectation(own, lineup, matchup);
    if (score > bestScore + 1e-12) {best = lineup; bestScore = score;}
  }
  const slot = planned.squad.indexOf(best[4]);
  const rotated = slot < 4 ? engine.rotateReserve(planned, slot) : planned;
  return engine.setBoardOrder(rotated, best.slice(0, 4));
}
export function playPolicy(engine, draft, seed, policy) {
  let t = engine.startTournament(draft.squad, draft.teamName, seed, draft.traits, draft.profiles, draft.format, draft.difficulty);
  let restChanges = 0, fatigue = 0, ready = 0, bonus = 0;
  while (t.round < engine.ROUND_COUNT) {
    const next = captainLineup(engine, t, policy);
    if (next.squad[4] !== t.squad[4]) restChanges++;
    t = engine.simulateRound(next);
    const match = t.rounds.at(-1).find(m => m.a === 'YOU' || m.b === 'YOU');
    fatigue += match.boards.reduce((sum, b) => sum + (match.a === 'YOU' ? b.a : b.b).fatigue, 0);
    // Effective Elo without the daily swing, and the trait/style share of it.
    for (const b of match.boards) {
      const p = match.a === 'YOU' ? b.a : b.b;
      ready += p.rating - p.performance; bonus += p.traitBonus + p.styleBonus;
    }
  }
  const own = t.teams.find(team => team.id === 'YOU');
  return {mp: own.mp, bp: own.bp, wins: own.w,
    place: engine.standings(t).findIndex(team => team.id === 'YOU') + 1,
    restChanges, meanFatiguePenalty: fatigue / 44, meanReadyElo: ready / 44, meanTraitStyleElo: bonus / 44};
}
export function meanCI(values) {
  const n = values.length, mean = values.reduce((sum, v) => sum + v, 0) / n;
  // Paired normal interval, with a conservative small-sample t approximation.
  if (n < 2) return {mean, interval95: null};
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (n - 1);
  const df = n - 1, z = 1.959963984540054;
  const critical = df === 1 ? 12.7062047364 : df === 2 ? 4.3026527297 :
    z + (z ** 3 + z) / (4 * df) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df ** 2);
  const half = critical * Math.sqrt(variance / n);
  return {mean, interval95: [mean - half, mean + half]};
}
export function summarize(rows, policies) {
  const distribution = values => {
    const sorted = [...values].sort((a, b) => a - b);
    return { ...meanCI(values), p10: sorted[Math.floor((sorted.length - 1) * 0.1)],
      median: sorted[Math.floor((sorted.length - 1) * 0.5)], p90: sorted[Math.floor((sorted.length - 1) * 0.9)]};
  };
  const histogram = values => Object.fromEntries([...new Set(values)].sort((a, b) => a - b).map(v => [v, values.filter(x => x === v).length]));
  return policies.map(policy => {
    const values = rows.map(row => row.outcomes[policy]);
    const paired = key => meanCI(rows.map(row => row.outcomes[policy][key] - row.outcomes.quick[key]));
    return {policy, n: rows.length, mp: distribution(values.map(r => r.mp)), bp: distribution(values.map(r => r.bp)),
      place: distribution(values.map(r => r.place)), wins: histogram(values.map(r => r.wins)),
      mpDistribution: histogram(values.map(r => r.mp)), placeDistribution: histogram(values.map(r => r.place)),
      paired: {mp: paired('mp'), bp: paired('bp'), place: paired('place')},
      restChanges: meanCI(values.map(r => r.restChanges)), meanFatiguePenalty: meanCI(values.map(r => r.meanFatiguePenalty))};
  });
}
export async function runTrials(inputs, tasks, workers) {
  const threads = [];
  try {
    const rows = []; let next = 0;
    await new Promise((resolve, reject) => {
      for (let i = 0; i < Math.min(workers, tasks.length); i++) {
        const worker = new Worker(new URL(import.meta.url), {workerData: inputs}); threads.push(worker);
        worker.on('error', reject);
        worker.on('exit', code => {if (code && rows.length < tasks.length) reject(Error(`Worker exit ${code}`));});
        worker.on('message', row => {
          if (row.error) {reject(Error(row.error)); return;}
          if (!row.ready) {rows.push(row); if (rows.length % 24 === 0) console.error(`${rows.length}/${tasks.length} paired trials`);}
          if (rows.length === tasks.length) resolve(); else if (next < tasks.length) worker.postMessage(tasks[next++]);
        });
      }
    });
    return rows;
  } finally {await Promise.all(threads.map(w => w.terminate()));}
}
if (!isMainThread) {
  const engine = await import(workerData.engineURL);
  engine.configureCatalogue(workerData.catalogue);
  parentPort.on('message', task => {
    try {
      const draft = {...workerData.drafts[task.index], format: task.format, difficulty: task.difficulty};
      const outcomes = Object.fromEntries(workerData.policies.map(policy => [policy, playPolicy(engine, draft, task.seed, policy)]));
      parentPort.postMessage({...task, outcomes});
    } catch (error) {parentPort.postMessage({error: error.stack});}
  });
  parentPort.postMessage({ready: true});
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const {values: a} = parseArgs({options: {runs: {type: 'string', default: '128'}, offset: {type: 'string', default: '0'},
    workers: {type: 'string', default: '2'}, formats: {type: 'string', default: 'swiss,round-robin'},
    difficulties: {type: 'string', default: 'normal,master,grandmaster'}, policies: {type: 'string', default: POLICIES.join(',')}, output: {type: 'string'}}});
  const runs = Number(a.runs), offset = Number(a.offset), workers = Number(a.workers);
  if (![runs, offset, workers].every(Number.isInteger) || runs < 1 || offset < 0 || workers < 1 || workers > 8) throw Error('Invalid audit sizes.');
  const formats = a.formats.split(','), difficulties = a.difficulties.split(','), policies = a.policies.split(',');
  for (const [values, allowed] of [[formats, ['swiss', 'round-robin']], [difficulties, ['normal', 'master', 'grandmaster']], [policies, POLICIES]])
    if (!values.length || new Set(values).size !== values.length || values.some(v => !allowed.includes(v))) throw Error('Invalid audit fields.');
  if (!policies.includes('quick')) throw Error('The paired baseline is required.');
  const db = openDatabase(':memory:'); const catalogue = await readCatalogue(db); db.close();
  const {sources, hashes} = await snapshotModules(file => readFileSync(new URL(`../dist/${file}`, import.meta.url), 'utf8'));
  const directory = mkdtempSync(join(tmpdir(), '11-0-0-captaincy-'));
  try {
    writeFileSync(join(directory, 'package.json'), '{"type":"module"}\n');
    for (const [file, source] of sources) {mkdirSync(dirname(join(directory, file)), {recursive: true}); writeFileSync(join(directory, file), source);}
    const engineURL = pathToFileURL(join(directory, 'engine.js')).href, engine = await import(engineURL);
    engine.configureCatalogue(catalogue);
    const drafts = Array.from({length: runs}, (_, i) => engine.completeDraft(engine.initialState(), engine.random((0x44524146 + Math.imul(offset + i, 997)) >>> 0)));
    const tasks = formats.flatMap(format => difficulties.flatMap(difficulty => drafts.map((_, index) =>
      ({format, difficulty, index, seed: (0x544f5552 + Math.imul(offset + index, 1009)) >>> 0}))));
    const rows = await runTrials({catalogue, drafts, engineURL, policies}, tasks, workers);
    rows.sort((a, b) => formats.indexOf(a.format) - formats.indexOf(b.format) || difficulties.indexOf(a.difficulty) - difficulties.indexOf(b.difficulty) || a.index - b.index);
    const report = {catalogueRelease: catalogue.metadata.release, rules: engine.RULES_VERSION, nodeVersion: process.version,
      scriptHash: createHash('sha256').update(readFileSync(fileURLToPath(import.meta.url))).digest('hex'), hashes, runs, offset,
      draftSeed: '(0x44524146 + (offset + index) * 997) >>> 0', tournamentSeed: '(0x544f5552 + (offset + index) * 1009) >>> 0',
      assignmentsHash: createHash('sha256').update(JSON.stringify(drafts)).digest('hex'),
      table: formats.flatMap(format => difficulties.map(difficulty => ({format, difficulty,
        policies: summarize(rows.filter(r => r.format === format && r.difficulty === difficulty), policies)}))), rows};
    const json = JSON.stringify(report, null, 2) + '\n';
    if (a.output) writeFileSync(a.output, json); else console.log(json);
  } finally {rmSync(directory, {recursive: true, force: true});}
}
