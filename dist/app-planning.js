import { playerName } from './player-biography.js';
// Match preparation, forecasts, board order and reserve controls.
import { copy } from './content.js';
import { $, modal } from './app-ui.js';
import {
  esc,
  sourceValue,
  traitBadge,
  profileMarkup,
  signed,
  icons,
  fatigueMarkup,
} from './app-markup.js';
import { ui } from './app-state.js';
import {
  previewRound,
  previewTeams,
  recommendedLineup,
  playerById,
  ROUND_COUNT,
  roundFixtures,
  lineupExpectation,
  standings,
} from './engine.js';
import { finalRoundStakes, finalRoundTarget } from './tournament-story.js';
import { contextLabel, traitLabel } from './traits.js';
import { styleById, nextFatigue } from './player-profile.js';
import { reserveOptions, boardPlacementOptions, matchupStatus, restTradeoff, specialistOrder } from './squad-strategy.js';

function matchupNote(player, opponent, context) {
  const notes = copy.planning, status = matchupStatus(player, opponent, context);
  return `<p class="matchup-note">${esc(copy.strategy.match(styleById(player.style).name,
    signed(player.styleBonus), traitLabel(player.trait), signed(player.traitBonus)))}</p>
    <p class="matchup-status">${notes.condition[status.condition]} ${esc(ui.state.mode === 'expert' ?
      status.opponentEffect > 0 ? notes.opponentFavour : status.opponentEffect < 0 ? notes.opponentHinder : notes.opponentNeutral :
      notes.opponentEffect(signed(status.opponentEffect)))}</p>`;
}

function placementComparison(options, context, index) {
  const notes = copy.planning, expert = ui.state.mode === 'expert';
  return `<details id="placement-options-${index}" class="placement-options"><summary>${notes.placement}</summary>
    <p>${expert ? notes.placementExpert : notes.placementHelp}</p>
    <table><thead><tr><th scope="col">${notes.player}</th>${expert ? '' : `<th scope="col">${notes.teamChange}</th>`}</tr></thead>
    <tbody>${options.map(option => {
      const status = matchupStatus(option.player, option.opponent, context);
      return `<tr><th scope="row">${esc(playerById(option.id).name)}<small class="from-board">${notes.fromBoard(option.from + 1)}</small>
      <small>${notes.condition[status.condition]}</small><small>${expert ? esc(status.opponentEffect > 0 ? notes.opponentFavour : status.opponentEffect < 0 ? notes.opponentHinder : notes.opponentNeutral) :
        esc(notes.placementEffect(signed(option.player.styleBonus), signed(option.player.traitBonus)))}</small>
      ${expert ? '' : `<small class="swap-scores">${notes.swapScores(option.slot + 1, signed(+option.here.toFixed(2)),
        option.from + 1, signed(+option.there.toFixed(2)))}</small>`}</th>
      ${expert ? '' : `<td class="placement-estimate">${signed(Number(option.change.toFixed(2)))}</td>`}</tr>`;
    }).join('')}</tbody></table></details>`;
}

// Explains the best arrangement of the current starters for the visible
// conditions. Expert names the moves without rating-derived estimates.
function specialistPlacement(tournament) {
  const notes = copy.planning, plan = specialistOrder(tournament), expert = ui.state.mode === 'expert';
  if (!plan) return '';
  const moves = plan.moves.map(move => notes.specialistMove(playerById(move.id).name, move.to + 1,
    contextLabel(move.context), move.preferred));
  return `<section class="specialist-placement" aria-labelledby="specialist-placement-title">
    <h3 id="specialist-placement-title">${notes.specialist}</h3><p>${notes.specialistHelp}</p>
    ${moves.length ? `<ul>${moves.map(text => `<li>${esc(text)}</li>`).join('')}</ul>${expert ? '' :
      `<p><strong>${esc(notes.specialistChange(signed(Number(plan.change.toFixed(2)))))}</strong></p>`}
      <button class="secondary-button" data-action="board-specialist">${notes.specialistApply}</button>` :
      `<p>${notes.specialistKeep}</p>`}</section>`;
}

function reserveComparison(tournament, own) {
  const notes = copy.strategy, reserve = playerById(tournament.squad[4]);
  const more = tournament.round + 1 < ROUND_COUNT;
  const incoming = restTradeoff(own, reserve.id);
  return `<details id="reserve-options" class="reserve-options"><summary>${notes.alternatives}</summary><p>${notes.alternativesHelp}</p>
    <p class="reserve-incoming"><strong>${esc(notes.incoming(reserve.name))}</strong></p>
    ${more ? `<p>${esc(copy.planning.reserveCost(reserve.name, incoming.restPenalty, incoming.playPenalty))}</p>` : ''}
    <table><thead><tr>
    <th scope="col">${notes.rest}</th><th scope="col">${notes.score}</th><th scope="col">${notes.delta}</th>
    </tr></thead><tbody>${reserveOptions(tournament).map(option => {
      const cost = restTradeoff(own, option.rest);
      return `<tr><th scope="row"><span class="rest-board">${notes.board} ${option.slot + 1}</span>
      ${esc(playerById(option.rest).name)}<small>${notes.restLoad(own.loads[option.rest], cost.restLoad)}</small>
      ${more ? `<small class="next-cost">${copy.planning.nextCost(cost.restPenalty, cost.playPenalty)}</small>` : ''}
      <small>${notes.reserveEffect(signed(option.player.styleBonus), signed(option.player.traitBonus))}</small></th>
      <td>${option.score.toFixed(2)}</td><td>${signed(Number(option.change.toFixed(2)))}</td></tr>`;
    }).join('')}</tbody></table>
    <p>${notes.scoreHelp}</p></details>`;
}
function rotationAdvice(own, rest, horizon, currentMP, recommendedMP) {
  const notes = copy.planning, slot = own.lineup.indexOf(rest.id);
  const move = slot === 4 ? notes.keep : notes.substitution(playerById(own.lineup[4]).name, slot + 1);
  const {restLoad, restPenalty, playPenalty} = restTradeoff(own, rest.id);
  const now = currentMP.toFixed(2), proposed = recommendedMP.toFixed(2);
  const outlook = now === proposed ? notes.unchanged(now) : notes.current(now, proposed);
  const recovery = horizon === 1 ? notes.lastRound :
    `${notes.recovery(own.loads[rest.id], restLoad, horizon)} ${notes.nextCost(restPenalty, playPenalty)}`;
  const cost = horizon > 1 && +proposed < +now ? ` ${notes.sacrifice}` : '';
  return `<p class="rotation-move">${esc(move)}</p><p>${recovery}</p><p class="rotation-outlook">${outlook}${cost}</p>`;
}
function forecastPlayer(p, white, opponent, context) {
  return `<div class="forecast-player"><span class="piece-colour"><i class="color-dot ${
    white ? 'white' : 'black'
  }" aria-hidden="true"></i>${white ? 'White' : 'Black'} pieces</span><strong>${
    playerName(p)
  }</strong><div class="forecast-ratings"><span>${
    sourceValue(p)
  }<small>SOURCE ELO</small></span><b>→</b><span>${
    p.baseRating
  }<small>GAME ELO</small></span><b>→</b><span>${
    p.rating
  }<small>EFFECTIVE ELO</small></span></div>${traitBadge(p, p.trait)}${
    profileMarkup(p, p.form)
  }${matchupNote(p, opponent, context)}<p class="rating-calculation">${sourceValue(p)} source ${
    signed(p.eraAdjustment ?? 0)
  } era = ${p.baseRating} game; ${signed(p.traitBonus)} trait ${signed(p.styleBonus)} style ${
    signed(p.formBonus)
  } form ${signed(p.performance)} daily −${p.fatigue} fatigue = <b>${
    p.rating
  }</b></p><p class="forecast-readiness">Load ${p.fatigueLoad}/100 · ${
    p.streak
  } consecutive rounds${
    p.drawShift
      ? ` · Draw modifier ${signed(Math.round(p.drawShift * 100))} pp`
      : ''
  }</p><p class="forecast-load">${copy.planning.playLoad(p.fatigueLoad, nextFatigue(p.fatigueLoad, true, p))}</p></div>`;
}
function forecastOdds(prob, us) {
  const win = us ? prob.win : prob.loss,
    loss = us ? prob.loss : prob.win;
  return `<div class="forecast-odds"><div class="odds-bar" aria-hidden="true"><span style="width:${
    win * 100
  }%"></span><span style="width:${prob.draw * 100}%"></span><span style="width:${
    loss * 100
  }%"></span></div><p><span><b>${Math.round(win * 100)}%</b> win</span><span><b>${
    Math.round(prob.draw * 100)
  }%</b> draw</span><span><b>${Math.round(loss * 100)}%</b> loss</span></p></div>`;
}
function boardChoice(board, index, us, team, squad, placements) {
  const id = squad[index], player = us ? board.a : board.b, other = us ? board.b : board.a;
  const white = us ? board.white : !board.white;
  const choices = team.players.filter(candidate => squad.slice(0, 4).includes(candidate));
  return `<section class="board-choice"><div class="forecast-board-heading">
    <h3><label for="board-order-${index}">${copy.draft.board(index + 1)}</label></h3>
    <span>${white ? copy.reveal.white : copy.reveal.black} · ${esc(contextLabel(board.context))}</span></div>
    <div class="board-order-row"><div class="board-order-player"><select id="board-order-${index}"
      data-board-order="${index}" aria-describedby="board-order-help">${choices.map(candidate => {
        const p = playerById(candidate);
        return `<option value="${esc(candidate)}" ${candidate === id ? 'selected' : ''}>${esc(p.name)} · ${p.rating} Elo</option>`;
      }).join('')}</select></div><div class="board-move-controls">${[-1, 1].map(direction => `
      <button data-action="board-move" data-slot="${index}" data-direction="${direction}"
        aria-label="${esc(copy.planning.moveBoard(player.name, direction))}"
        ${index + direction < 0 || index + direction > 3 ? 'disabled' : ''}>${direction < 0 ? '↑' : '↓'}</button>`).join('')}</div>
      <p class="board-order-opponent">vs <strong>${playerName(other)}</strong> · ${other.baseRating} ${copy.draft.gameRating}</p>
    </div>${placementComparison(placements, board.context, index)}</section>`;
}

export function matchPreview() {
  matchPreparation();
}
export function matchPreparation(focusBoard = null, message = '') {
  if (ui.state.phase !== 'tournament' || ui.busy) return;
  const t = ui.state.tournament,
    match = previewRound(t),
    us = match.a === 'YOU';
  const teams = previewTeams(t),
    own = teams.find((team) => team.id === 'YOU'),
    opponent = teams.find((team) => team.id === (us ? match.b : match.a));
  const expected = match.boards.reduce(
    (sum, b) => sum + (us ? b.probabilities.win : b.probabilities.loss) + b.probabilities.draw / 2,
    0,
  );
  if (!ui.boardOrderDialogActive) {
    ui.planningBaseline = expected;
    ui.planningTrigger = document.activeElement?.dataset.action || 'preview';
  }
  const openNotes = ui.boardOrderDialogActive
    ? [...document.querySelectorAll('#dialog details[id][open]')].map(note => note.id) : [];
  const scroll = ui.boardOrderDialogActive ? $('#dialog').scrollTop : 0;
  ui.boardOrderDialogActive = true;
  const recommended = recommendedLineup(t),
    rest = playerById(recommended[4]),
    horizon = Math.min(3, ROUND_COUNT - t.round);
  const fixture = roundFixtures(t).find((m) => m.a === 'YOU' || m.b === 'YOU'),
    matchup = {
      opponent,
      boards: fixture.boards,
      side: us ? 'a' : 'b',
    };
  const currentMP = lineupExpectation(own, t.squad, matchup),
    recommendedMP = lineupExpectation(own, recommended, matchup);
  const difference = expected - ui.planningBaseline, placements = boardPlacementOptions(t);
  modal(
    `<span class="section-number">ROUND ${
      t.round + 1
    } / MATCH PREPARATION</span><h2 id="dialog-title">Match sheet</h2>` +
      `
    <div class="preview-matchup">` +
      `<div><span>✦ YOUR TEAM</span><strong>${
        esc(ui.state.teamName)
      }</strong></div><span class="matchup-versus">vs</span><div><span>${
        esc(opponent.flag)
      } OPPOSITION</span><strong>${esc(opponent.name)}</strong></div></div>
    ${horizon === 1 ? `<p class="planning-note round-stakes"><strong>${esc(finalRoundStakes(finalRoundTarget(standings(t), opponent.id)))}</strong></p>` : ''}<div class="preparation-summary"><div aria-live="polite"><strong>${
        expected.toFixed(2)
      } / 4</strong><span>projected board points</span><small>${
        signed(Number(difference.toFixed(2)))
      } ${copy.planning.change}</small></div>` +
      `<button class="primary-button" data-action="plan-play">Play round ${
        t.round + 1
      } →</button><button class="secondary-button" data-action="plan-reveal">${copy.reveal.choice}</button></div>
    <div class="preparation-lineup"><div class="reserve-selection">
    <div class="preparation-reserve">` +
      `<label class="input-label" for="rest-player">REST THIS ROUND</label><select id="rest-player">${
        own.players
          .map(
            (id) =>
              `<option value="${esc(id)}" ${id === t.squad[4] ? 'selected' : ''}>${
                esc(playerById(id).name)
              } · load ${own.loads[id]}/100</option>`,
          )
          .join('')
      }</select><p>The incoming reserve takes the vacated board. A round of rest removes 30 load and moves ` +
      `form toward neutral.</p></div>${reserveComparison(t, own)}</div>
    <aside class="lineup-advice"><h3>${copy.planning.advice}</h3>` +
      `<strong>Rest: ${playerName(rest)}</strong>${rotationAdvice(own, rest, horizon, currentMP, recommendedMP)}
      <button class="secondary-button" data-action="recommend-lineup">Use recommended lineup ${
        icons.spin
      }</button></aside></div>
    <p id="board-order-help" class="planning-note">Swap starters using a board ` +
      `selector or move buttons. Changes save immediately. Opponents, colours, conditions and each player's ` +
      `daily performance stay fixed.</p>
    <p class="board-order-status" role="status">${esc(message)}</p>${specialistPlacement(t)}
    <div class="board-choices">${match.boards.map((board, index) =>
      boardChoice(board, index, us, own, t.squad, placements[index])).join('')}</div>
    <div class="match-forecast"><h3>${copy.planning.forecasts}</h3>${match.boards.map((board, index) => {
      const player = us ? board.a : board.b, other = us ? board.b : board.a;
      const white = us ? board.white : !board.white;
      return `<article><div class="forecast-board-heading"><h3>${copy.draft.board(index + 1)}</h3>
        <span>${esc(contextLabel(board.context))}</span></div>${forecastOdds(board.probabilities, us)}
        <div class="forecast-pair">${forecastPlayer(player, white, other, board.context)}
        ${forecastPlayer(other, !white, player, board.context)}</div></article>`;
    }).join('')}</div>
    <div class="preview-reserves">${
        [own, opponent]
          .map(
            (team) =>
              `<div><span>${team.id === 'YOU' ? 'YOUR RESERVE' : 'OPPONENT RESERVE'}</span><strong>${
                playerName(playerById(team.lineup[4]))
              }</strong>${fatigueMarkup(team, team.lineup[4], true)}</div>`,
          )
          .join('')
      }</div>
    <p class="planning-note">Projected board points sum the four visible board expectations. ` +
      `White receives 28 Elo. The planner uses the same traits, profiles and recovery rules for both teams ` +
      `and cannot see future results.</p>
    <div class="planning-actions">` +
      `<button class="secondary-button" data-action="board-sort">Order by rating</button>` +
      `<button class="secondary-button" data-action="profiles">Review team profiles ↗</button>` +
      `<button class="text-button" data-action="close">Done</button></div>`,
    'planning',
  );
  for (const id of openNotes) {
    const note = document.getElementById(id);
    if (note) note.open = true;
  }
  $('#dialog').scrollTop = scroll;
  if (focusBoard !== null)
    $(
      `#board-order-${focusBoard}`,
    ).focus();
}
export function rotate() {
  matchPreparation();
  $('#rest-player')?.focus();
}
export function arrangeBoards(focusBoard = null, message = '') {
  matchPreparation(focusBoard, message);
}
