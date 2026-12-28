import {rankedStamp} from './app-leaderboard.js';
import {tournamentStamp} from './app-replay.js';
// Live tournament and results views. Shared report markup lives in app-reports.
export {runHistory,runDetails} from './app-run-history.js';
export {ordinal} from './app-reports.js';
import { playerName } from './player-biography.js';
import { copy } from './content.js';
import { ui } from './app-state.js';
import {
  esc,
  label,
  icons,
  traitBadge,
  profileMarkup,
  eraLine,
  fatigueMarkup,
  eraNotice,
} from './app-markup.js';
import { userMatch, matchReport, standingsTable, storyPanel, ordinal, victoryMarkup } from './app-reports.js';
import { ROUND_COUNT, standings, playerById, pairTeams } from './engine.js';
import { finalRoundTarget, finalRoundStakes } from './tournament-story.js';
import { snapshotRun } from './run-history.js';
import { matchRevealMarkup } from './app-reveal.js';
function tournamentSquad() {
  const t = ui.state.tournament,
    own = t.teams.find((team) => team.id === 'YOU');
  return (
    `<div class="live-squad"><div class="live-squad-title">` +
    `<span class="section-number">${copy.tournament.squad}</span>` +
    (ui.state.phase === 'results' ? '' : `<button class="text-button" data-action="rotate">${copy.tournament.rotateReserve} ${
      icons.spin
    }</button>`) + `</div><button class="text-button profile-button" data-action="profiles">${copy.tournament.teamProfiles} ` +
    `↗</button><div class="live-player-list">${
      t.squad
        .map((id, i) => {
          const p = playerById(id);
          return `<div class="live-player"><span class="live-player-position"><span class="sr-only">${i === 4 ? copy.draft.reserve : copy.draft.board(i + 1)}</span><span aria-hidden="true">${
            i === 4
              ? 'R'
              : `0${i + 1}`
          }</span></span><span aria-hidden="true">${esc(p.flag)}</span><strong>${playerName(p)}${
            traitBadge(p, ui.state.traits[id])
          }${profileMarkup(ui.state.profiles[id], own.forms[id])}<small>${
            esc(copy.tournament.squadLine(p.rating, eraLine(p), t.streaks[id]))
          }</small>${
            fatigueMarkup(own, id, i === 4)
          }</strong><span class="energy ${i === 4 ? 'resting' : ''}" aria-hidden="true" title="${
            i === 4
              ? copy.tournament.resting
              : copy.tournament.streak(t.streaks[id])
          }">${i === 4 ? '↺' : '●'}</span></div>`;
        })
        .join('')
    }</div></div>`
  );
}
function finalRoundNote(tournament, rows) {
  if (tournament.round !== ROUND_COUNT - 1) return '';
  const pair = pairTeams(tournament).find(ids => ids.includes('YOU'));
  const target = finalRoundTarget(rows, pair.find(id => id !== 'YOU'));
  return `<div class="planning-note round-stakes"><strong>${esc(finalRoundStakes(target))}</strong></div>`;
}

function tournamentActions(done, rows) {
  const round = ui.state.tournament.round;
  return `<section class="next-round" aria-label="${
    done ? copy.tournament.resultActions : copy.tournament.nextActions
  }"><div class="round-intro">${
    done
      ? victoryMarkup(rows, userMatch(round)) ||
        `<span class="next-round-label">${copy.tournament.complete}</span><strong>${copy.tournament.finished}</strong>`
      : `<div class="next-round-label"><span class="mint-dot"></span> ${copy.tournament.nextUp(round + 1)}</div>${finalRoundNote(ui.state.tournament, rows)}`
  }</div><div class="round-actions">${
    done
      ? `<button class="primary-button" data-action="share">${copy.tournament.copyResult} <span>↗</span></button>` +
        `<button class="secondary-button" data-action="reset">${copy.tournament.another} ${
          icons.spin
        }</button><button class="text-button" data-action="result-card">${copy.resultCard.open} ↗</button>` +
        `<button class="text-button" data-action="career">${copy.replay.career} ↗</button>`
      : `<button class="secondary-button preview-button" data-action="preview" ${
        ui.busy ? 'disabled' : ''
      }>${copy.tournament.matchSheet} ↗</button><button class="primary-button" data-action="next" ${
        ui.busy ? 'disabled' : ''
      }>${
        ui.busy
          ? copy.tournament.playing
          : copy.tournament.playRound(round + 1)
      } <span>→</span></button><button class="secondary-button" data-action="reveal" ${
        ui.busy ? 'disabled' : ''
      }>${copy.reveal.choice}</button><button class="text-button board-order-button" data-action="board-order" ${
        ui.busy ? 'disabled' : ''
      }>${copy.tournament.arrange} ⇅</button><button class="text-button simulate-all" data-action="finish" ${
        ui.busy ? 'disabled' : ''
      }>${esc(copy.tournament.finish)} ↗</button>`
  }</div></section>`;
}
export function renderTournament() {
  if (ui.reveal) return matchRevealMarkup();
  const t = ui.state.tournament,
    done = ui.state.phase === 'results',
    me = t.teams.find((x) => x.id === 'YOU'),
    rows = standings(t),
    rank = rows.findIndex((x) => x.id === 'YOU') + 1;
  const round = ui.selectedRound || t.round;
  return (
    `<div class="tournament-hero content-wrap"><h1 tabindex="-1">${esc(ui.state.teamName)}</h1>
      ${tournamentStamp()}<p class="tournament-progress">${
        done ? copy.tournament.finalPlace(ordinal(rank), t.teams.length)
          : t.round ? copy.tournament.progress(ordinal(rank), t.round) : copy.tournament.beforeStart
      }</p></div>${rankedStamp()}<div class="content-wrap tournament-content">` +
    `<section class="tournament-stats"><div><span>${copy.tournament.matchRecord}</span><strong>${me.w}<i>–</i>${
      me.d
    }<i>–</i>${
      me.l
    }</strong><small>${copy.tournament.recordKey}</small></div><div><span>${copy.tournament.position}</span><strong>${
      String(rank).padStart(2, '0')
    }<small> / ${t.teams.length}</small></strong></div><div><span>${copy.tournament.matchPoints}</span><strong>${me.mp}<small> / ${
      t.round * 2 || 22
    }</small></strong><small>${copy.tournament.matchPointRule}</small></div><div><span>${copy.tournament.boardPoints}</span>` +
    `<strong>${label(me.bp)}<small> / ${
      t.round * 4 || 44
    }</small></strong></div></section>${
      tournamentActions(done, rows)
    }${done ? storyPanel(snapshotRun(ui.state)) : ''}` +
    `<div class="tournament-layout"><div class="tournament-main"><section class="match-panel">` +
    `<div class="match-panel-toolbar"><div class="view-tabs" role="group" aria-label="${copy.tournament.viewLabel}">` +
    `<button class="${
      ui.view === 'matches' ? 'active' : ''
    }" data-action="view" data-view="matches" aria-pressed="${ui.view === 'matches'}">${copy.tournament.reports}</button><button class="${
      ui.view === 'standings' ? 'active' : ''
    }" data-action="view" data-view="standings" aria-pressed="${ui.view === 'standings'}">${copy.tournament.standings}</button></div><div class="match-tools">` +
    `<button class="text-button" data-action="explorer">${copy.tournament.explorer} ↗</button>` +
    `<button class="text-button" data-action="traits">${copy.tournament.traits} ↗</button>` +
    `<button class="text-button" data-action="field">${copy.tournament.field} ↗</button></div></div>${
      ui.view === 'standings'
        ? standingsTable(true)
        : `<div class="round-tabs" role="group" aria-label="${copy.tournament.roundLabel}">${
          Array.from(
            {
              length: 11,
            },
            (_, i) => {
              const m = userMatch(i + 1),
                result = m ? (m.ourPoints > 2 ? 'won' : m.ourPoints === 2 ? 'drawn' : 'lost') : 'unplayed';
              return `<button data-action="round" data-round="${i + 1}" aria-pressed="${round === i + 1}" class="${
                round === i + 1 ? 'active' : ''
              } ${m ? result : ''}" ${
                i >= t.round ? 'disabled' : ''
              }>${String(i + 1).padStart(2, '0')}<span>${
                copy.tournament.roundResults[result]
              }</span><span class="sr-only">${copy.tournament.roundResultNames[result]}</span></button>`;
            },
          ).join('')
        }</div>${matchReport(round)}`
    }</section>${
      done || ui.view === 'standings'
        ? ''
        : `<div class="mini-leaderboard"><div class="mini-leaderboard-heading"><h3>${copy.tournament.table}</h3>` +
          `<button class="text-button" data-action="view" data-view="standings">${copy.tournament.allTeams(t.teams.length)} ↗</button></div>${standingsTable()}</div>`
    }</div><aside class="tournament-aside">${
      tournamentSquad()
    }</aside></div>${eraNotice()}<div class="reset-row"><span><span class="mint-dot"></span> ${
      done
        ? copy.tournament.finishedSave
        : copy.tournament.saved
    }</span><button class="text-button" data-action="reset">${copy.tournament.newDraft} ${
      icons.spin
    }</button></div></div>`
  );
}
