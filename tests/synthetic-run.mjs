// Small hand-made completed reports for presentation tests. They contain only
// the fields read by tournament-story.js and result-card.js, not a valid save.
const TEAMS = ['YOU', 'A', 'B', 'C'];

// rounds: [{opponent, scores: [4 board scores for YOU], other: points of the
// first remaining team against the second, lineup?: squad indexes, players?: {index: fields}}]
export function syntheticRun(rounds, {teamName = 'Test XI', names = ['P1', 'P2', 'P3', 'P4', 'P5'], seed = 7} = {}) {
  const squad = names.map((name, i) => ({id: `S:${i}`, personId: `p:${i}`, name, flag: '🇺🇸', federation: 'USA',
    offerKind: 'country', year: 1960 + i, rating: 2800 - i * 10, rawRating: 2790 - i * 10, trait: i ? 'theory' : null,
    traitInfo: {career: false, name: i ? 'Opening specialist' : 'No trait', description: 'Test.'}}));
  const totals = new Map(TEAMS.map(id => [id, {w: 0, d: 0, l: 0, mp: 0, bp: 0}]));
  const add = (id, points) => {
    const t = totals.get(id);
    t[points > 2 ? 'w' : points === 2 ? 'd' : 'l']++; t.mp += points > 2 ? 2 : points === 2 ? 1 : 0; t.bp += points;
  };
  const report = rounds.map(({opponent, scores, other = 2, lineup = [0, 1, 2, 3], players = {}}, round) => {
    const rest = TEAMS.filter(id => id !== 'YOU' && id !== opponent);
    const points = scores.reduce((sum, s) => sum + s, 0);
    add('YOU', points); add(opponent, 4 - points); add(rest[0], other); add(rest[1], 4 - other);
    const boards = scores.map((score, b) => ({
      a: {id: squad[lineup[b]].id, name: squad[lineup[b]].name, streak: round, traitBonus: 0, fatigue: 0, ...players[lineup[b]]},
      b: {id: `${opponent}:${b}`, name: `${opponent} board ${b + 1}`},
      score, white: b % 2 === 0, probabilities: {win: 0.4, draw: 0.3, loss: 0.3},
    }));
    return {matches: [{a: 'YOU', b: opponent, points}, {a: rest[0], b: rest[1], points: other}],
      match: {a: 'YOU', b: opponent, points, boards}};
  });
  const standings = TEAMS.map(id => ({id, name: id === 'YOU' ? teamName : `Team ${id}`, flag: '🇺🇸',
    ...totals.get(id), sb: 0, seedingRating: id === 'YOU' ? 2700 : 2600}))
    .sort((a, b) => b.mp - a.mp || b.bp - a.bp || b.seedingRating - a.seedingRating || a.id.localeCompare(b.id));
  const own = standings.find(t => t.id === 'YOU');
  return {version: 1, id: `synthetic-${seed}`, completedAt: '2026-12-24T00:00:00.000Z', teamName, mode: 'classic', seed,
    difficulty: 'normal', format: 'swiss', catalogueRelease: 'synthetic-release', rulesVersion: 'test-rules',
    rank: standings.indexOf(own) + 1, summary: {w: own.w, d: own.d, l: own.l, mp: own.mp, bp: own.bp, sb: own.sb},
    squad, standings, rounds: report};
}

export const opponents = index => TEAMS[1 + (index % 3)];
