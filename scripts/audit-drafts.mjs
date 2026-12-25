// Hold captaincy constant while varying legal, offer-by-offer draft choices.
import {createHash} from 'node:crypto';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import {wilson} from './audit-balance.mjs';
import {runTrials, meanCI} from './audit-captaincy.mjs';
import {snapshotModules} from './audit-modules.mjs';

const basePolicies = ['rating', 'profile', 'coverage'];
const sha256 = data => createHash('sha256').update(data).digest('hex');
const mean = values => values.reduce((a, b) => a + b, 0) / values.length;

export function draftPolicy(engine, candidateFit, policy, seed) {
  let state = engine.initialState();
  const picks = [];
  for (let slot = 0; slot < 5; slot++) {
    // As in audit-simulation, isolate the offer stream from previous rolls.
    state = engine.drawOffer(state, engine.random(seed ^ Math.imul(slot + 1, 0x9E3779B1)));
    const {offer, squad, traits, profiles} = state;
    const rating = id => engine.playerById(id).rating;
    const eligible = offer.players.filter(id => engine.canDraft(engine.playerById(id), squad));
    const highest = eligible.sort((a, b) => rating(b) - rating(a))[0];
    const ranked = engine.rankedCandidates(offer, squad, traits, profiles);
    const value = id => engine.draftValue(engine.playerById(id), offer.traits[id], offer.profiles[id]);
    const best = value(ranked[0]);
    let id = policy === 'rating' ? highest : ranked[0];
    if (policy === 'coverage') {
      let most = -1;
      for (const player of ranked) {
        if (best - value(player) > 0.01) break;
        const fit = candidateFit(offer.traits[player], offer.profiles[player], squad, traits, profiles);
        const adds = fit.adds.length + fit.addsCounters.length;
        if (adds > most) {most = adds; id = player;}
      }
    }
    picks.push({id, highest, gap: rating(highest) - rating(id), profile: ranked[0]});
    state = engine.selectPlayer(state, id, slot);
    if (state.squad[slot] !== id) throw Error('Invalid draft selection.');
  }
  return {draft: {...state, squad: engine.sortBoards(state.squad)}, picks};
}

function summarize(rows, policy) {
  const outcomes = rows.map(row => row[policy]);
  const titles = outcomes.filter(r => r.place === 1).length;
  const changes = rows.map(row => row[policy].mp - row.rating.mp);
  const summary = {titles, titleRate: titles / rows.length, title95: wilson(titles, rows.length),
    matchWinRate: mean(outcomes.map(r => r.wins / 11)), place: mean(outcomes.map(r => r.place)),
    mp: mean(outcomes.map(r => r.mp)), pairedMP: meanCI(changes),
    ahead: changes.filter(x => x > 0).length, behind: changes.filter(x => x < 0).length};
  if (policy === 'candidate') summary.pairedVsProfile = meanCI(rows.map(row => row.candidate.mp - row.profile.mp));
  return summary;
}
// Copy one dist directory's engine graph into a temporary module directory.
async function snapshotDist(readSource, directory) {
  const snapshot = await snapshotModules(readSource, undefined, ['squad-strategy.js']);
  writeFileSync(join(directory, 'package.json'), '{"type":"module"}');
  for (const [file, source] of snapshot.sources) writeFileSync(join(directory, file), source);
  return {...snapshot, engineURL: pathToFileURL(join(directory, 'engine.js')).href};
}

async function main() {
  const {values} = parseArgs({options: {runs: {type: 'string', default: '256'}, offset: {type: 'string', default: '0'},
    workers: {type: 'string', default: '4'}, output: {type: 'string'}, candidate: {type: 'string'}}});
  const runs = Number(values.runs), offset = Number(values.offset), workers = Number(values.workers);
  if (![runs, offset, workers].every(Number.isSafeInteger) || runs < 1 || runs > 10000 ||
    offset < 0 || offset + runs > 2 ** 32 || workers < 1 || workers > 8) throw Error('Invalid audit sizes.');
  const db = openDatabase(':memory:');
  let catalogue;
  try {catalogue = await readCatalogue(db);} finally {db.close();}
  const directory = mkdtempSync(join(tmpdir(), '11-0-0-drafts-'));
  try {
    const {hashes, engineURL} = await snapshotDist(file => readFileSync(new URL('../dist/' + file, import.meta.url), 'utf8'), directory);
    const engine = await import(engineURL);
    engine.configureCatalogue(catalogue);
    const {candidateFit} = await import(new URL('squad-strategy.js', engineURL));
    // Optional candidate: another dist directory's Quick Draft (its Profile
    // policy) on the same draft seeds. Every squad plays the tournaments with
    // this working tree's engine and captain, so the comparison isolates the
    // draft decisions. Candidates changing tournament rules need audit-balance.
    const policies = values.candidate ? [...basePolicies, 'candidate'] : basePolicies;
    let candidate;
    if (values.candidate) {
      const candidateDirectory = join(directory, 'candidate');
      mkdirSync(candidateDirectory);
      const root = resolve(values.candidate);
      const snapshot = await snapshotDist(file => readFileSync(join(root, file), 'utf8'), candidateDirectory);
      candidate = {hashes: snapshot.hashes, engine: await import(snapshot.engineURL)};
      candidate.engine.configureCatalogue(catalogue);
    }
    const {FORMATS} = await import(new URL('tournament-formats.js', engineURL));
    const {DIFFICULTIES} = await import(new URL('tournament-difficulties.js', engineURL));
    const fields = FORMATS.flatMap(({id: format}) => DIFFICULTIES.map(difficulty => ({format, difficulty})));
    const drafts = [], tasks = [];
    const trials = Array.from({length: runs}, (_, i) => {
      const draftSeed = (0x1bfda550 + Math.imul(offset + i + 1, 997)) >>> 0;
      const seed = (0x544f5552 + Math.imul(offset + i, 1009)) >>> 0;
      const picks = {}, indices = {}, results = fields.map(() => ({}));
      // Identical drafts on a seed have exactly the same deterministic path.
      const sameSeed = new Map();
      for (const policy of policies) {
        const selection = policy === 'candidate' ? draftPolicy(candidate.engine, candidateFit, 'profile', draftSeed) :
          draftPolicy(engine, candidateFit, policy, draftSeed);
        const key = JSON.stringify(selection.draft);
        if (!sameSeed.has(key)) {
          const index = drafts.push(selection.draft) - 1;
          sameSeed.set(key, index);
          fields.forEach((field, f) => tasks.push({...field, f, i, index, seed}));
        }
        indices[policy] = sameSeed.get(key);
        picks[policy] = selection.picks;
      }
      return {draftSeed, seed, indices, picks, results};
    });
    const rows = await runTrials({catalogue, drafts, engineURL, policies: ['boards']}, tasks, workers);
    for (const {i, f, index, outcomes} of rows) {
      const trial = trials[i];
      for (const policy of policies) if (trial.indices[policy] === index) trial.results[f][policy] = outcomes.boards;
    }
    const table = fields.flatMap((field, f) => policies.map(policy =>
      ({...field, policy, ...summarize(trials.map(t => t.results[f]), policy)})));
    const overall = policies.map(policy => {
      const picks = trials.flatMap(t => t.picks[policy]);
      const row = {policy, lower: picks.filter(p => p.gap > 0).length, differentFromProfile: picks.filter(p => p.profile !== p.id).length,
        differentSquads: trials.filter(t => t.indices[policy] !== t.indices.rating).length,
        pairedMP: meanCI(trials.map(t => mean(t.results.map(r => r[policy].mp - r.rating.mp))))};
      if (policy === 'candidate') {
        row.picksDifferentFromMain = trials.reduce((n, t) => n + t.picks.candidate.filter((p, slot) => p.id !== t.picks.profile[slot].id).length, 0);
        row.differentFromProfileSquads = trials.filter(t => t.indices.candidate !== t.indices.profile).length;
        row.pairedVsProfile = meanCI(trials.map(t => mean(t.results.map(r => r.candidate.mp - r.profile.mp))));
      }
      return row;
    });
    const scripts = Object.fromEntries(['audit-drafts.mjs', 'audit-captaincy.mjs', 'audit-balance.mjs', 'audit-modules.mjs']
      .map(file => [file, sha256(readFileSync(new URL(file, import.meta.url)))]));
    const report = {runs, offset, node: process.version, rules: engine.RULES_VERSION, release: catalogue.metadata.release,
      hashes, scripts, assignmentsHash: sha256(JSON.stringify(drafts)), tournamentsPlayed: rows.length,
      ...(candidate && {candidateHashes: candidate.hashes}), overall, table, fields, trials, drafts};
    const json = JSON.stringify(report) + '\n';
    if (values.output) writeFileSync(values.output, json); else process.stdout.write(json);
  } finally {rmSync(directory, {recursive: true, force: true});}
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
