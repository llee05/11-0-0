// Read archived observations only. Never reconstruct readiness with current rules.
import { difficultyId } from './tournament-difficulties.js';
import { tournamentStory } from './tournament-story.js';

export function summarizeRun(run) {
  const story = tournamentStory(run);
  const totals = new Map(story.players.map(player => [player.id, player]));
  const teams = new Map(run.standings.map(team => [team.id, team]));
  const histories = new Map(run.squad.map(player => [player.id, []]));
  let totalMatchPoints = 0;
  const rounds = run.rounds.map(({ match }, index) => {
    const us = match.a === 'YOU';
    const boards = match.boards.map((board, boardIndex) => {
      const player = us ? board.a : board.b;
      return {
        id: player.id, board: boardIndex + 1,
        score: us ? board.score : 1 - board.score,
        beforeLoad: player.fatigueLoad, afterLoad: player.afterFatigue,
      };
    });
    const byId = new Map(boards.map(board => [board.id, board]));
    const resting = [];
    for (const player of run.squad) {
      const played = byId.get(player.id);
      if (!played) resting.push(player.id);
      histories.get(player.id).push({
        round: index + 1, board: played?.board ?? null, score: played?.score ?? null,
        beforeLoad: played?.beforeLoad ?? null, afterLoad: played?.afterLoad ?? null,
      });
    }
    const points = us ? match.points : 4 - match.points;
    const matchPoints = points > 2 ? 2 : points === 2 ? 1 : 0;
    totalMatchPoints += matchPoints;
    const opponent = teams.get(us ? match.b : match.a);
    return {
      round: index + 1, opponent: { name: opponent.name, flag: opponent.flag },
      points, matchPoints,
      result: points > 2 ? 'w' : points === 2 ? 'd' : 'l',
      totalMatchPoints,
      boards, resting,
    };
  });
  const players = run.squad.map((player, index) => {
    const history = histories.get(player.id);
    const loads = history.flatMap(row => [row.beforeLoad, row.afterLoad]).filter(Number.isFinite);
    return {
      ...structuredClone(player), ...totals.get(player.id), finalBoard: index < 4 ? index + 1 : null,
      rests: history.filter(row => row.board === null).length, history,
      // Rest-round snapshots are absent from the archive, even when final load exists.
      peakRecordedLoad: loads.length ? Math.max(...loads) : null,
    };
  });
  return {
    id: run.id, teamName: run.teamName, completedAt: run.completedAt,
    difficulty: difficultyId(run.difficulty), format: run.format ?? 'swiss', mode: run.mode,
    seed: run.seed, dailyDate: run.daily?.date ?? null, fieldSize: run.standings.length,
    rulesVersion: run.rulesVersion, catalogueRelease: run.catalogueRelease,
    ratingRules: run.ratingRules ?? null, rank: run.rank, summary: { ...run.summary },
    players, rounds,
  };
}

export function compareRunReports(left, right) {
  const runs = [summarizeRun(left), summarizeRun(right)];
  const differences = ['difficulty', 'format', 'seed', 'fieldSize', 'mode', 'rulesVersion', 'catalogueRelease', 'ratingRules']
    .filter(key => runs[0][key] !== runs[1][key]);
  return { runs, differences };
}
