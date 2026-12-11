// Node-only source loading shared by local SQLite and the hosted seed build.
// Construct rows lazily: an unchanged persistent database needs only the release.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {buildSeed, CATALOGUE_FORMAT, LEGENDS_DATA} from './catalog-seed.mjs';

const root = new URL('../', import.meta.url);
export function loadCatalogueSource() {
  const dataset = readFileSync(new URL('data/fide-snapshots.json', root), 'utf8');
  const federations = readFileSync(new URL('data/federations.json', root), 'utf8');
  let historical = 'null';
  try {historical = readFileSync(new URL('data/historical-snapshots.json', root), 'utf8');} catch {}
  const release = createHash('sha256').update(CATALOGUE_FORMAT + dataset + federations + historical).digest('hex');
  return {
    release,
    createSeed: () => buildSeed(JSON.parse(dataset), JSON.parse(federations), JSON.parse(historical), LEGENDS_DATA),
  };
}
