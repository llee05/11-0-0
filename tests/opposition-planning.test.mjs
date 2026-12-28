import test from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../dist/engine.js';
import {OPPONENT_POLICIES} from '../dist/tournament-difficulties.js';
import {loadCatalogue} from '../scripts/ruleset-guard.mjs';

await loadCatalogue();
const draft = game.completeDraft(game.initialState(), game.random(11));

// Full round preparation and the played board reports are witnesses for the
// single-match path. Manually displace the original first board before and
// after round one so the recorded order differs from the proposed order.
for (const format of ['swiss', 'round-robin']) for (const policy of OPPONENT_POLICIES) {
  test(`match forecasts and exact-slot advice agree with the field in ${format} under ${policy}`, () => {
    let t = game.startTournament(draft.squad, draft.teamName, 8711, draft.traits, draft.profiles,
      format, 'normal', policy);
    t = game.simulateRound(game.rotateReserve(t, 0));
    t = game.setBoardOrder(game.rotateReserve(t, 1), [
      t.squad[2], t.squad[4], t.squad[0], t.squad[3],
    ]);
    const before = JSON.stringify(t), teams = game.previewTeams(t);
    const fixture = game.roundFixtures(t).find(f => [f.a, f.b].includes('YOU'));
    const side = fixture.a === 'YOU' ? 'a' : 'b';
    const opponent = teams.find(team => team.id === (side === 'a' ? fixture.b : fixture.a));
    const expected = game.planLineup(t.teams[0], 11 - t.round, {opponent, boards: fixture.boards, side}, t.squad);
    assert.deepEqual(game.recommendedLineup(t), expected);
    const forecast = game.previewRound(t);
    assert.deepEqual(forecast.boards.map(board => board[side].id), t.squad.slice(0, 4));
    assert.deepEqual(forecast.boards.map(board => board[side === 'a' ? 'b' : 'a'].id), opponent.lineup.slice(0, 4));
    const match = game.simulateRound(t).rounds.at(-1).find(m => m.a === fixture.a && m.b === fixture.b);
    for (const [i, board] of forecast.boards.entries()) {
      const {score, ...played} = structuredClone(match.boards[i]);
      assert.ok([0, 0.5, 1].includes(score));
      for (const player of [played.a, played.b]) {
        delete player.afterFatigue;
        delete player.afterForm;
      }
      assert.deepEqual(played, board);
      const expected = 1 / (1 + 10 ** (-(board.a.rating - board.b.rating + (board.white ? 28 : -28)) / 320));
      assert.ok(Math.abs(board.probabilities.win + board.probabilities.draw / 2 - expected) < 1e-14);
    }
    assert.equal(JSON.stringify(t), before);
  });
}
