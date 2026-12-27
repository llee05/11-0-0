// Independent read-only registration oracle. Start with SQL editions, without
// using the assembled opponent tables, roster ranking or selection helpers.
import assert from 'node:assert/strict';
import {random} from '../dist/engine-random.js';

const rankTeams = (a, b) => b.total - a.total || a.id.localeCompare(b.id);
const nationalEditions = `
  SELECT e.id, e.person_id AS person, e.snapshot_id AS snapshot, s.federation,
         s.year, e.rank, e.rating, e.raw_rating AS raw
  FROM snapshot_players e JOIN country_snapshots s ON s.id = e.snapshot_id
  WHERE s.kind = 'country'`;

function roster(id, members) {
  return {
    id, code: members[0].federation, players: members.map(row => row.id),
    people: members.map(row => row.person), total: members.slice(0, 4).reduce((sum, p) => sum + p.rating, 0),
  };
}

export async function sqlPools(db, catalogue) {
  const rows = await db.all(nationalEditions + ' ORDER BY snapshot, rank');
  const snapshots = Map.groupBy(rows, row => row.snapshot);
  const eligible = [], historical = [];
  const published = new Map(catalogue.opponentPool.nations.map(n => [n.id, n]));
  assert.equal(published.size, snapshots.size);
  for (const [id, members] of snapshots) {
    assert.deepEqual(members.map(p => p.rank), [1, 2, 3, 4, 5], id);
    assert.equal(new Set(members.map(p => p.person)).size, 5, id);
    assert.ok(members.every((p, i) => i === 0 || members[i - 1].raw >= p.raw), id);
    assert.deepEqual(published.get(id).players, members.map(p => p.id), id);
    if (members[0].raw >= 2700) eligible.push(id);
    const boards = members.toSorted((a, b) => b.rating - a.rating || a.id.localeCompare(b.id));
    historical.push(roster('historical:' + id, boards));
  }
  assert.deepEqual(catalogue.nations.filter(n => n.kind === 'country').map(n => n.id).sort(), eligible.sort());

  // Choose each person's best edition globally before partitioning by period
  // federation. An early federation cannot reclaim someone after a transfer.
  const divisions = await db.all(`
    WITH national AS (${nationalEditions}), editions AS (
      SELECT *, ROW_NUMBER() OVER (
        PARTITION BY person ORDER BY rating DESC, year DESC, federation, id
      ) AS priority FROM national
    ), boards AS (
      SELECT *, ROW_NUMBER() OVER (
        PARTITION BY federation ORDER BY rating DESC, year DESC, id
      ) AS board FROM editions WHERE priority = 1
    ) SELECT * FROM boards WHERE board <= 10 ORDER BY federation, board`);
  const allTime = [];
  for (const [code, members] of Map.groupBy(divisions, p => p.federation)) {
    for (const [first, division] of [[0, 'A'], [5, 'B']]) {
      const five = members.slice(first, first + 5);
      if (five.length === 5 && five[0].rating > 2500) allTime.push(roster(`alltime:${code}:${division}`, five));
    }
  }
  const ranked = allTime.sort(rankTeams);
  const byPerson = Map.groupBy(rows, row => row.person);
  const fieldMembers = ranked.slice(0, 49).flatMap(team => team.players);
  const selected = new Set(fieldMembers);
  const examples = [];
  let transfers = 0, latestYearTies = 0;
  for (const editions of byPerson.values()) {
    const chosen = editions.find(edition => selected.has(edition.id));
    if (!chosen) continue;
    const federations = [...new Set(editions.map(p => p.federation))];
    const tied = editions.filter(p => p.rating === chosen.rating && p.year < chosen.year);
    if (federations.length > 1) transfers++;
    if (tied.length) latestYearTies++;
    if (federations.length > 1 && tied.length && examples.length < 3) {
      examples.push({chosen: chosen.id, rating: chosen.rating, tied: tied.map(p => p.id), federations});
    }
  }
  return {historical: historical.sort(rankTeams), allTime: ranked,
    summary: {snapshots: snapshots.size, draftable: eligible.length, editions: rows.length,
      selectedAllTimePeople: selected.size, transfers, latestYearTies, examples,
      cutoff: ranked.slice(48, 50).map(({id, total}) => ({id, total}))}};
}

export function expectedField(pools, count, difficulty, seed) {
  if (difficulty === 'grandmaster') return pools.allTime.slice(0, count);
  const field = [], people = new Set(), federations = new Map();
  const limit = difficulty === 'master' && count === 49 ? 2 : 1;
  const available = team => (federations.get(team.code) ?? 0) < limit && team.people.every(id => !people.has(id));
  const take = team => {
    field.push(team);
    federations.set(team.code, (federations.get(team.code) ?? 0) + 1);
    for (const person of team.people) people.add(person);
  };
  if (difficulty === 'master') {
    for (const team of pools.historical) {
      if (available(team)) take(team);
      if (field.length === count) break;
    }
  } else {
    const draw = random(seed ^ 0x4649454c), scale = count === 49 ? 30 : 22;
    let candidates = pools.historical.map(team => ({team, weight: 2 ** ((team.total / 4 - 2600) / scale)}));
    while (field.length < count) {
      candidates = candidates.filter(({team}) => available(team));
      let sum = 0;
      const endpoints = candidates.map(({weight}) => sum += weight);
      const ticket = draw() * sum;
      take(candidates[endpoints.findIndex(end => end > ticket)].team);
    }
  }
  assert.equal(field.length, count);
  return field.sort(rankTeams);
}
