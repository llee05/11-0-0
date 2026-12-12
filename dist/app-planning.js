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
} from './engine.js';
import { contextLabel, traitLabel } from './traits.js';
import { styleById, nextFatigue } from './player-profile.js';
import { reserveOptions, boardPlacementOptions, matchupStatus } from './squad-strategy.js';

function matchupNote(player, opponent, context) {
  const notes = copy.planning, status = matchupStatus(player, opponent, context);
  return `<p class="matchup-note">${esc(copy.strategy.match(styleById(player.style).name,
    signed(player.styleBonus), traitLabel(player.trait), signed(player.traitBonus)))}</p>
    <p class="matchup-status">${notes.condition[status.condition]} ${esc(ui.state.mode === 'expert' ?
      status.opponentEffect > 0 ? notes.opponentFavour : status.opponentEffect < 0 ? notes.opponentHinder : notes.opponentNeutral :
      notes.opponentEffect(signed(status.opponentEffect)))}</p>`;
}

function placementComparison(options, context) {
  const notes = copy.planning, expert = ui.state.mode === 'expert';
  return `<details class="placement-options"><summary>${notes.placement}</summary>
    <p>${expert ? notes.placementExpert : notes.placementHelp}</p>
    <table><thead><tr><th scope="col">${notes.player}</th>${expert ? '' : `<th scope="col">${notes.teamChange}</th>`}</tr></thead>
    <tbody>${options.map(option => {
      const status = matchupStatus(option.player, option.opponent, context);
      return `<tr><th scope="row">${esc(playerById(option.id).name)}<small>${notes.fromBoard(option.from + 1)}</small>
      <small>${notes.condition[status.condition]}</small><small>${expert ? esc(status.opponentEffect > 0 ? notes.opponentFavour : status.opponentEffect < 0 ? notes.opponentHinder : notes.opponentNeutral) :
        esc(notes.placementEffect(signed(option.player.styleBonus), signed(option.player.traitBonus)))}</small></th>
      ${expert ? '' : `<td class="placement-estimate">${signed(Number(option.change.toFixed(2)))}</td>`}</tr>`;
    }).join('')}</tbody></table></details>`;
}

function reserveComparison(tournament, own) {
  const notes = copy.strategy, reserve = playerById(tournament.squad[4]);
  return `<details class="reserve-options"><summary>${notes.alternatives}</summary><p>${notes.alternativesHelp}</p>
    <p><strong>${esc(notes.incoming(reserve.name))}</strong></p><table><thead><tr>
    <th scope="col">${notes.board}</th><th scope="col">${notes.rest}</th><th scope="col">${notes.score}</th><th scope="col">${notes.delta}</th>
    </tr></thead><tbody>${reserveOptions(tournament).map(option => `<tr><td>${option.slot + 1}</td>
      <th scope="row">${esc(playerById(option.rest).name)}<small>${notes.restLoad(own.loads[option.rest], Math.max(0, own.loads[option.rest] - 30))}</small><small>${notes.reserveEffect(signed(option.player.styleBonus), signed(option.player.traitBonus))}</small></th>
      <td>${option.score.toFixed(2)}</td><td>${signed(Number(option.change.toFixed(2)))}</td></tr>`).join('')}</tbody></table>
    <p>${notes.scoreHelp}</p></details>`;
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
    <div class="preparation-summary"><div aria-live="polite"><strong>${
        expected.toFixed(2)
      } / 4</strong><span>projected board points</span><small>${
        signed(Number(difference.toFixed(2)))
      } ${copy.planning.change}</small></div>` +
      `<button class="primary-button" data-action="plan-play">Play round ${
        t.round + 1
      } →</button><button class="secondary-button" data-action="plan-reveal">${copy.reveal.choice}</button></div>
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
      `form toward neutral.</p></div>${reserveComparison(t, own)}
    <aside class="lineup-advice"><h3>${copy.planning.advice}</h3>` +
      `<strong>Rest: ${playerName(rest)}</strong><p>Load ${own.loads[rest.id]} → ${
        Math.max(0, own.loads[rest.id] - 30)
      } after this round. The planner weighs matchups and recovery over ${
        horizon
      } remaining ${
        horizon === 1 ? 'round' : 'rounds'
      }.</p><p>Current-round planner expectation: ${currentMP.toFixed(2)} → ${
        recommendedMP.toFixed(2)
      } / 2 match points. This uses neutral daily performance; recovery can favour a lower immediate ` +
      `score.</p><button class="secondary-button" data-action="recommend-lineup">Use recommended lineup ${
        icons.spin
      }</button></aside>
    <p id="board-order-help" class="planning-note">Swap starters using a board ` +
      `selector or move buttons. Changes save immediately. Opponents, colours, conditions and each player's ` +
      `daily performance stay fixed.</p>
    <p class="board-order-status" role="status">${esc(message)}</p>
    <div class="match-forecast">${
        match.boards
          .map((b, i) => {
            const a = us ? b.a : b.b,
              other = us ? b.b : b.a,
              white = us ? b.white : !b.white,
              id = t.squad[i];
            return (
              `<article><div class="forecast-board-heading"><h3>Board ${i + 1}</h3><span>${
                esc(contextLabel(b.context))
              }</span></div>
        <div class="board-order-row"><div class="board-order-position">` +
              `<label for="board-order-${i}">Board ${
                i + 1
              }</label></div><div class="board-order-player"><select id="board-order-${
                i
              }" data-board-order="${i}" aria-describedby="board-order-help">${
                own.players
                  .filter((candidate) => t.squad.slice(0, 4).includes(candidate))
                  .map(
                    (candidate) =>
                      `<option value="${esc(candidate)}" ${id === candidate ? 'selected' : ''}>${
                        esc(playerById(candidate).name)
                      } · ${playerById(candidate).rating} Elo</option>`,
                  )
                  .join('')
              }</select></div><div class="board-move-controls">${
                [-1, 1]
                  .map(
                    (direction) =>
                      `<button data-action="board-move" data-slot="${i}" data-direction="${
                        direction
                      }" aria-label="Move ${esc(a.name)} ${direction < 0 ? 'up' : 'down'} one board" ${
                        i + direction < 0 || i + direction > 3 ? 'disabled' : ''
                      }>${direction < 0 ? '↑' : '↓'}</button>`,
                  )
                  .join('')
              }</div><p class="board-order-opponent">vs <strong>${playerName(other)}</strong> · ${
                other.baseRating
              } game Elo</p></div>
        <div class="forecast-pair">${forecastPlayer(a, white, other, b.context)}${
                forecastPlayer(other, !white, a, b.context)
              }</div>${forecastOdds(b.probabilities, us)}${placementComparison(placements[i], b.context)}</article>`
            );
          })
          .join('')
      }</div>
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
