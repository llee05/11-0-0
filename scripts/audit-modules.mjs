// Snapshot the complete relative ES-module graph, including historical layouts.
// Source loading stays with the caller so every file comes from one Git revision
// or one working tree. Experiments never import live modules by accident.
import {createHash} from 'node:crypto';
import {posix} from 'node:path';

export async function snapshotModules(readSource, transform = (file, source) => source, extraRoots = []) {
  const sources = new Map();
  async function visit(file) {
    if (sources.has(file)) return;
    const source = transform(file, await readSource(file));
    sources.set(file, source);
    const imports = /(?:^|\n)\s*(?:import|export)\s+(?:[^'";]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;
    for (const [, specifier] of source.matchAll(imports)) {
      const dependency = posix.normalize(posix.join(posix.dirname(file), specifier));
      if (dependency.startsWith('../') || !dependency.endsWith('.js')) throw new Error(`Unsupported audit dependency: ${specifier}`);
      await visit(dependency);
    }
  }
  await visit('engine.js');
  for (const file of extraRoots) await visit(file);
  return {
    sources,
    hashes: Object.fromEntries([...sources].map(([file, source]) =>
      [file, createHash('sha256').update(source).digest('hex')])),
  };
}

export function changeScale(source, scale) {
  if (/export const ELO_SCALE = \d+;/.test(source)) return source.replace(/export const ELO_SCALE = \d+;/, `export const ELO_SCALE = ${scale};`);
  const original = 'const expected=1/(1+10**(-difference/400));';
  if (!source.includes(original)) throw new Error('Cannot locate the Elo scale for this experiment.');
  return source.replace(original, `const expected=1/(1+10**(-difference/${scale}));`);
}

export function eloScale(sources) {
  for (const source of sources.values()) {
    const scale = source.match(/export const ELO_SCALE = (\d+);/) || source.match(/10\*\*\(-difference\/(\d+)\)/);
    if (scale) return Number(scale[1]);
  }
  throw new Error('Cannot identify the audited Elo scale.');
}
