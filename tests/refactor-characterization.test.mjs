import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {captureCharacterization} from './refactor-scenarios.mjs';

const fixture = JSON.parse(readFileSync(new URL('./refactor-fixtures.json', import.meta.url)));
test('public engine, catalogue, saves and markup retain their characterized outputs', async () => {
  const observed = await captureCharacterization();
  assert.deepEqual(Object.keys(observed), Object.keys(fixture.observations));
  for (const [name, value] of Object.entries(observed)) assert.equal(value, fixture.observations[name], name);
});
