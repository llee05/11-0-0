import test from 'node:test';
import assert from 'node:assert/strict';
import {copy} from '../dist/content.js';
import {PLAYER_BIOS} from '../dist/player-bios-data.js';
import {ratingHistory, ratingPlot, ratingHistoryMarkup, notableGamesFor, notableGamesMarkup} from '../dist/player-records.js';
import {biographyMarkup, playerName} from '../dist/player-biography.js';
import {BROWSER_ASSETS} from '../scripts/browser-assets.mjs';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';

const observation = (id, date, rawRating, rating, estimated = false) => ({
  id, personId: 'one', name: 'Example', rawRating, rating, estimated,
  source: {date, url: 'https://example.org/list'},
});

test('rating history isolates canonical people, orders dates and deduplicates identical observations without changing source data', () => {
  const opened = observation('opened', '2002-01-01', 2720, 2740);
  const rows = [opened, observation('early', '1990-01-01', 2600, 2650),
    observation('duplicate', '2002-01-01', 2720, 2740),
    {...opened, id: 'namesake', personId: 'two', rawRating: 2999},
    observation('bad-date', '2001-02-31', 2600, 2650),
    observation('missing', '2004-01-01', 2650, undefined)];
  const before = structuredClone(rows);
  const points = ratingHistory(opened, rows);
  assert.deepEqual(points.map(p => p.id), ['early', 'opened']);
  assert.deepEqual(rows, before);
  assert.equal(points[1].rawRating, 2720); assert.equal(points[1].rating, 2740);
  assert.equal(points[0].source, 'https://example.org/list');
  assert.equal(ratingHistory({...opened, id: 'archived', source: {...opened.source, date: '2006-01-01'}}, rows).length, 3);
  assert.equal(ratingHistory({...opened, rating: undefined}, []).length, 0);
  assert.equal(ratingHistory({...opened, rawRating: null}, []).length, 0);
});


const linkedPlayer = player => {
  const attribute = playerName(player).match(/data-player="([^"]+)"/)[1];
  return JSON.parse(attribute.replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
};

test('archived player links retain stored base observations and opened-edition markers in records', () => {
  const earlier = observation('earlier', '2000-01-01', 2680, 2700);
  const archived = observation('archived', '2002-01-01', 2720, 2740);
  archived.source.url = 'https://example.org/archived';
  const editions = [earlier];
  const report = {...archived, baseRating: 2740, rating: 2817, performance: 8};
  const before = structuredClone({archived, report, editions});
  for (const player of [archived, report]) {
    const reference = linkedPlayer(player);
    assert.equal(reference.rating, 2740);
    assert.deepEqual(ratingHistory(reference, editions).map(p => [p.id, p.rawRating, p.rating]),
      [['earlier', 2680, 2700], ['archived', 2720, 2740]]);
    const html = biographyMarkup(reference, editions);
    assert.match(html, /class="rating-selected"/);
    assert.match(html, /class="rating-opened"><th scope="row">2002-01-01 · Opened edition<\/th><td>2720<\/td><td>2740<\/td>/);
    const sources = html.slice(html.indexOf('id="bio-panel-sources"'));
    assert.match(sources, /<h4>Rating history<\/h4>/);
    assert.match(sources, /href="https:\/\/example.org\/archived"/);
    assert.doesNotMatch(html, /2817/);
  }
  const missingBase = {...report};
  delete missingBase.baseRating;
  for (const player of [missingBase, {...report, baseRating: null}, {...archived, rating: undefined}]) {
    const reference = linkedPlayer(player);
    assert.equal(reference.rating, undefined);
    assert.deepEqual(ratingHistory(reference, editions).map(p => p.id), ['earlier']);
    assert.doesNotMatch(biographyMarkup(reference, editions), /rating-selected|rating-opened|2817/);
  }
  assert.deepEqual({archived, report, editions}, before);
});

test('reference rendering does not access storage, network or randomness or mutate its inputs', t => {
  const forbidden = name => () => { assert.fail(`Reference rendering accessed ${name}`); };
  for (const name of ['localStorage', 'sessionStorage', 'indexedDB', 'caches', 'fetch', 'XMLHttpRequest', 'WebSocket']) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {configurable: true, get: forbidden(name)});
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else delete globalThis[name];
    });
  }
  t.mock.method(Math, 'random', forbidden('Math.random'));
  const rows = [observation('early', '2000-01-01', 2680, 2700), observation('opened', '2002-01-01', 2720, 2740)];
  const player = {...rows[1], personId: 'fide:5000017'};
  rows.forEach(p => { p.personId = player.personId; });
  const before = structuredClone({player, rows});
  const points = ratingHistory(player, rows), pointsBefore = structuredClone(points);
  assert.equal(ratingPlot(points).points.length, 2);
  assert.match(ratingHistoryMarkup(player, rows), /rating-opened/);
  assert.ok(notableGamesFor(player.personId).length > 0);
  assert.match(notableGamesMarkup(player.personId), /Kramnik/);
  assert.match(biographyMarkup(linkedPlayer(player), rows), /id="bio-tab-ratings"/);
  assert.deepEqual({player, rows}, before);
  assert.deepEqual(points, pointsBefore);
});

test('plot uses elapsed dates, covers both rating scales and handles flat or single-point data', () => {
  const rows = [observation('a', '2000-01-01', 2700, 2750), observation('b', '2001-01-01', 2700, 2750), observation('c', '2010-01-01', 2700, 2750)];
  const plot = ratingPlot(ratingHistory(rows[0], rows));
  assert.ok(plot.points[1].x - plot.points[0].x < (plot.points[2].x - plot.points[0].x) / 5);
  for (const p of plot.points) {
    assert.ok(p.rawY >= 22 && p.rawY <= 182); assert.ok(p.gameY >= 22 && p.gameY <= 182);
    assert.ok(p.x >= 52 && p.x <= 344);
  }
  assert.equal(ratingPlot(ratingHistory(rows[0], [rows[0]])).points[0].x, 198);
  assert.equal(ratingPlot([]), null);
  assert.equal(ratingHistoryMarkup(rows[0], [rows[0]]), '');
});

test('graph separates estimation systems, labels both curves and exposes all source observations as a native table', () => {
  const rows = [observation('a', '1968-01-01', 2650, 2700, true), observation('b', '1970-01-01', 2660, 2710, true),
    observation('c', '1972-07-01', 2650, 2690), observation('d', '1974-05-01', 2670, 2700)];
  const html = ratingHistoryMarkup({...rows[0], name: '<Example>'}, rows);
  assert.equal([...html.matchAll(/<polyline /g)].length, 4);
  assert.equal([...html.matchAll(/<tr/g)].length, 5);
  assert.match(html, /role="img" aria-label="Sampled rating history for &lt;Example&gt;"/);
  assert.match(html, /Source rating/); assert.match(html, /Era-balanced game rating/);
  assert.match(html, /Chessmetrics estimates and published FIDE ratings use different methods/);
  assert.match(html, /including editions after/);
  assert.match(html, /<details class="rating-observations">/);
  assert.match(html, /<th scope="row">1968-01-01 · Opened edition/);
  assert.equal([...html.matchAll(/href="https:\/\/example.org\/list"/g)].length, 4);
  assert.doesNotMatch(html, /NaN|Infinity|<Example>/);
  rows[0].source.url = 'javascript:alert(1)';
  assert.doesNotMatch(ratingHistoryMarkup(rows[0], rows), /javascript:/);
});

test('notable games and supplementary style records have evidence, canonical participants and centralised wording', () => {
  const c = copy.playerRecords, ids = new Set();
  const sources = field => {
    assert.ok(field.sources.length > 0);
    field.sources.forEach(url => assert.match(url, /^https:\/\/[^\s]+$/));
  };
  assert.equal(c.notableGames.length, 12);
  for (const g of c.notableGames) {
    assert.ok(!ids.has(g.id)); ids.add(g.id);
    assert.ok(Number.isInteger(g.year) && g.year >= 1851 && g.year <= 2026);
    assert.ok(Number.isInteger(g.round) && g.round > 0);
    assert.ok(g.event.trim()); assert.ok(['1–0', '0–1', '½–½'].includes(g.result)); sources(g);
    for (const p of [g.white, g.black]) {
      assert.ok(p.name.trim());
      assert.ok(typeof p.id === 'string' && p.id.length > 0);
      assert.ok(notableGamesFor(p.id).includes(g));
      if (PLAYER_BIOS.players[p.id]) {
        // The given name must agree with the biography, preventing wrong-ID links.
        assert.ok(PLAYER_BIOS.players[p.id].en.fullName.text.includes(p.name.split(' ').at(-1)), p.name);
      }
    }
    assert.notEqual(g.white.id, g.black.id);
  }
  for (const [id, field] of Object.entries(c.styles)) {
    assert.ok(PLAYER_BIOS.players[id]); assert.ok(field.text.split(/\s+/).length >= 35); sources(field);
    assert.match(biographyMarkup({id, personId: id, name: id}), new RegExp(c.styleContext));
  }
  assert.equal(notableGamesMarkup('unknown'), '');
  assert.match(notableGamesMarkup('fide:5000017'), /Kramnik|0–1/);
  assert.match(notableGamesMarkup('fide:8603677'), /½–½/);
  assert.equal(notableGamesFor('chessmetrics:37943').length, 0); // Fine is not Euwe.
  for (const key of ['ratings', 'games', 'styleContext', 'historyScope', 'historyNote', 'gameNote', 'estimateNote',
    'sourceRating', 'gameRating', 'selected', 'date', 'basis', 'observations', 'white', 'black', 'result', 'gamesNote']) {
    assert.ok(typeof c[key] === 'string' && c[key].length > 0, key);
  }
});

test('post-war championship records preserve source colours and results and distinguish the two Petrosians', () => {
  const expected = [
    ['wch-1954-9', 1954, 9, 'chessmetrics:123392', 'chessmetrics:15154', '1–0'],
    ['wch-1960-6', 1960, 6, 'chessmetrics:15154', 'historical:tal mikhail n', '0–1'],
    ['wch-1966-10', 1966, 10, 'historical:petrosian tigran', 'fide:600024', '1–0'],
    ['wch-1972-6', 1972, 6, 'historical:fischer robert james', 'fide:600024', '1–0'],
  ];
  const people = new Set();
  for (const [id, year, round, white, black, result] of expected) {
    const game = copy.playerRecords.notableGames.find(g => g.id === id);
    assert.ok(game, id);
    assert.deepEqual([game.year, game.round, game.white.id, game.black.id, game.result],
      [year, round, white, black, result]);
    const source = `https://www.olimpbase.org/ind-wcc/wc${year}-wch.html`;
    assert.ok(game.sources.includes(source));
    for (const personId of [white, black]) {
      people.add(personId);
      assert.ok(notableGamesFor(personId).includes(game));
      const html = notableGamesMarkup(personId);
      assert.ok(html.includes(`White: ${game.white.name}<br>Black: ${game.black.name}`));
      assert.ok(html.includes(`Result (White–Black): <strong>${result}</strong>`));
      assert.ok(html.includes(`href="${source}"`));
      assert.match(biographyMarkup({id: personId, personId, name: personId}), /id="bio-tab-games"/);
    }
  }
  assert.equal(people.size, 6);
  assert.equal(notableGamesFor('fide:13301616').length, 0);
  assert.equal(notableGamesMarkup('fide:13301616'), '');
});

test('real catalogue graphs retain exact observations, integrate in records and join the static/offline cohort', async () => {
  const db = openDatabase(':memory:');
  try {
    const catalogue = await readCatalogue(db);
    const players = [...catalogue.players, ...catalogue.opponentPool.players], before = structuredClone(players);
    const people = new Map(players.map(p => [p.personId, p]));
    let coverage = 0;
    for (const player of people.values()) {
      const history = ratingHistory(player, players), html = ratingHistoryMarkup(player, players);
      if (new Set(history.map(p => p.date)).size < 2) { assert.equal(html, ''); continue; }
      coverage++;
      for (const point of history) {
        const source = players.find(p => p.id === point.id);
        assert.equal(point.rawRating, source.rawRating); assert.equal(point.rating, source.rating);
      }
      assert.doesNotMatch(html, /undefined|NaN|Infinity/);
    }
    assert.ok(coverage > 2000);
    for (const game of copy.playerRecords.notableGames) for (const person of [game.white, game.black]) {
      assert.ok(players.some(p => p.personId === person.id && p.name.includes(person.name.split(' ').at(-1))), person.name);
    }
    const euwe = players.find(p => p.personId === 'historical:euwe max');
    assert.match(biographyMarkup(euwe, players), /id="bio-tab-games"/);
    const carlsen = players.find(p => p.personId === 'fide:1503014');
    const html = biographyMarkup(carlsen, players);
    assert.match(html, /2004-01-01/); // Below-cutoff source observations remain in reference history.
    assert.match(html, /id="bio-tab-ratings"/); assert.match(html, /id="bio-tab-games"/);
    assert.match(html, /id="bio-panel-ratings"[^>]+hidden/);
    assert.deepEqual(players, before);
    assert.ok(BROWSER_ASSETS.includes('player-records.js'));
  } finally { db.close(); }
});

test('Spassky’s losses in 1966 and 1972 keep their colours, opponents and results in his record', () => {
  // The match scores give Petrosian White in game ten, Fischer White in game six.
  const spassky = 'fide:600024';
  const losses = notableGamesFor(spassky).map(g => [g.year, g.round, g.white.id, g.black.id, g.result]);
  assert.deepEqual(losses.filter(([year]) => year === 1966 || year === 1972).sort(([a], [b]) => a - b), [
    [1966, 10, 'historical:petrosian tigran', spassky, '1–0'],
    [1972, 6, 'historical:fischer robert james', spassky, '1–0'],
  ]);
});
