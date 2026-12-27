// Build an isolated Quick Draft experiment. The candidate reads a fixed public
// reference population. It has no access to the player's tournament or seed.
import assert from 'node:assert/strict';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {snapshotModules} from './audit-modules.mjs';
import {loadCatalogue} from './ruleset-guard.mjs';
import {playerById, tournamentOpponents} from '../dist/engine-catalogue.js';
import {fixedProfile, STYLES} from '../dist/player-profile.js';
import {careerProfile, TRAITS} from '../dist/traits.js';

export function referencePopulation() {
  // Equal exposure across the six fields. Include all five registered players,
  // without assuming we know which four the opposing captain will start.
  const weights = new Map();
  function add(trait, style, weight) {
    const key = JSON.stringify([trait, style]);
    weights.set(key, (weights.get(key) ?? 0) + weight);
  }
  let unknown = 0;
  const samples = 32;
  for (const count of [49, 11]) {
    for (const difficulty of ['normal', 'master', 'grandmaster']) {
      const distinct = difficulty === 'normal' ? samples : 1;
      const weight = 1 / (6 * distinct * count * 5);
      for (let i = 0; i < distinct; i++) {
        const seed = (0x52454653 + i * 997) >>> 0;
        for (const team of tournamentOpponents(difficulty, count, seed)) {
          for (const id of team.players) {
            const player = playerById(id), profile = fixedProfile(player);
            if (profile) add(careerProfile(player).trait, profile.style, weight);
            else unknown += weight;
          }
        }
      }
    }
  }
  for (const {id: style} of STYLES) {
    add(null, style, unknown * 0.25 / STYLES.length);
    for (const {id: trait} of TRAITS) add(trait, style, unknown * 0.75 / (STYLES.length * TRAITS.length));
  }
  return Array.from(weights, ([key, weight]) => {
    const [trait, style] = JSON.parse(key);
    return {trait, style, weight};
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw Error('Supply a new directory for the experimental engine.');
  const directory = resolve(process.argv[2]);
  mkdirSync(directory); // Refuse to overwrite an existing experiment or checkout.
  await loadCatalogue();
  const prior = referencePopulation();
  assert.ok(Math.abs(prior.reduce((sum, p) => sum + p.weight, 0) - 1) < 1e-10);
  const {sources} = await snapshotModules(file => readFileSync(new URL('../dist/' + file, import.meta.url), 'utf8'),
    undefined, ['squad-strategy.js']);
  // Reuse the unmodified condition resolver from the foundation. Only the
  // draft sees the new population. Both planners keep their original outlook.
  const referenceModule = [
    "import {conditionOutlook as calculate, CONDITIONS} from './player-profile.js';",
    'const references = ' + JSON.stringify(prior) + ';',
    `const cache = new Map();
export function conditionOutlook(trait, style, rating) {
  const key = JSON.stringify([trait, style, rating]);
  if (!cache.has(key)) cache.set(key, calculate(trait, style, rating, references));
  return cache.get(key);
}
export function profileOutlook(trait, style, rating) {
  const rows = conditionOutlook(trait, style, rating);
  return rows.reduce((sum, row, i) => ({
    bonus: sum.bonus + CONDITIONS[i].weight * row.bonus,
    draw: sum.draw + CONDITIONS[i].weight * row.draw,
  }), {bonus: 0, draw: 0});
}`,
  ].join('\n');
  const draft = sources.get('engine-draft.js');
  for (const name of ['profileOutlook', 'conditionOutlook']) assert.ok(draft.includes('  ' + name + ',\n'));
  sources.set('engine-draft.js', "import {profileOutlook, conditionOutlook} from './draft-reference.js';\n" +
    draft.replace('  profileOutlook,\n', '').replace('  conditionOutlook,\n', ''));
  sources.set('draft-reference.js', referenceModule);
  for (const [file, source] of sources) writeFileSync(join(directory, file), source);
  writeFileSync(join(directory, 'package.json'), '{"type":"module"}\n');
}
