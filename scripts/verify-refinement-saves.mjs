// A matching identity in audit-carry-forward means "current", which says
// nothing about whether the candidate can actually restore and replay a save.
// Keep the original probe shape and add the eight manual/finished/ranked cases.
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual, parseArgs} from 'node:util';
import {gunzipSync, gzipSync} from 'node:zlib';
import {restoreSave} from '../dist/engine.js';
import {replayTournament} from '../dist/engine-tournament.js';
import {rankedAction, rankedState} from '../dist/ranked-run.js';
import {withinRoundoff, V8_LINE} from '../tests/machine-roundoff.mjs';
import {captureProbe} from './audit-carry-forward.mjs';
import {captureSaves} from './capture-active-saves.mjs';
import {loadCatalogue} from './ruleset-guard.mjs';

// Ranked registration builds these maps in pick order. The independent
// reconstruction knows only sorted starters, and the maps retain their order
// across rounds. Align just these four reconstructed maps after checking
// every key and value. Never rewrite the save or the ranked transcript.
export function alignPlayerMaps(replay, saved) {
  const own = t => t.teams.find(team => team.id === 'YOU');
  for (const [actual, expected] of [[replay, saved], [own(replay), own(saved)]]) {
    for (const key of ['streaks', 'loads']) {
      if (!isDeepStrictEqual(actual[key], expected[key])) return false;
      actual[key] = Object.fromEntries(Object.keys(expected[key]).map(id => [id, actual[key][id]]));
    }
  }
  return true;
}

export function verifySave(raw, v8) {
  const saved = JSON.parse(raw);
  const restored = restoreSave(JSON.parse(raw));
  if (!restored) return 'rejected';
  const carried = saved.catalogueRelease !== restored.catalogueRelease || saved.rulesVersion !== restored.rulesVersion;
  if (carried) {
    if (saved.ranked || saved.phase === 'results') return 'unexpected migration';
    saved.catalogueRelease = restored.catalogueRelease;
    saved.rulesVersion = restored.rulesVersion;
  }
  if (JSON.stringify(restored) !== (carried ? JSON.stringify(saved) : raw)) return 'changed';
  const matches = (actual, expected) => v8 === V8_LINE
    ? JSON.stringify(actual) === JSON.stringify(expected)
    : isDeepStrictEqual(withinRoundoff(JSON.parse(JSON.stringify(actual)), expected), expected);
  if (saved.tournament) {
    const replay = replayTournament(restored.tournament);
    if (!alignPlayerMaps(replay, saved.tournament) || !matches(replay, saved.tournament)) return 'replay differs';
  }
  if (saved.ranked) {
    const {actions, ...ticket} = saved.ranked;
    const start = rankedState(ticket, saved.mode, saved.teamName);
    const played = actions.reduce(rankedAction, start);
    if (JSON.stringify(played.ranked.actions) !== JSON.stringify(actions) || !matches(played, saved))
      return 'ranked actions differ';
  }
  return carried ? 'carried' : 'unchanged';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const {values: {capture, check}} = parseArgs({options: {capture: {type: 'string'}, check: {type: 'string'}}});
  if (!!capture === !!check) throw Error('Give either --capture or --check and a path to the frozen probe.');
  if (capture) {
    const manual = await captureSaves(); // also configures the in-memory catalogue
    const probe = {...captureProbe(), manual, v8: V8_LINE};
    writeFileSync(capture, gzipSync(JSON.stringify(probe)), {flag: 'wx'});
  } else {
    await loadCatalogue();
    const {saves, manual, v8} = JSON.parse(gunzipSync(readFileSync(check)));
    if (saves.length !== 72 || Object.keys(manual.saves).length !== 8 || !v8) throw Error('Incomplete probe');
    const rows = saves.map(({format, difficulty, round, trial, game}) =>
      [[format, difficulty, trial, round ?? 'draft'].join('/'), JSON.stringify(game)]);
    const results = [...rows, ...Object.entries(manual.saves)].map(([name, raw]) => {
      try {return {name, result: verifySave(raw, v8)};}
      catch (error) {return {name, result: 'error', message: error.message};}
    });
    console.log(JSON.stringify({from: manual.identity, v8, currentV8: V8_LINE, results}, null, 2));
    if (results.some(row => !['unchanged', 'carried'].includes(row.result))) process.exitCode = 1;
  }
}
