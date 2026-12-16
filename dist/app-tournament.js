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
    `<button class="text-button" data-action="rotate" ${
      ui.state.phase === 'results' ? 'disabled' : ''
    }>Rotate reserve ${
      icons.spin
    }</button></div><button class="text-button profile-button" data-action="profiles">Team profiles ` +
    `↗</button><div class="live-player-list">${
      t.squad
        .map((id, i) => {
          const p = playerById(id);
          return `<div class="live-player"><span class="live-player-position">${
            i === 4
              ? 'R'
              : `0${i + 1}`
          }</span><span>${p.flag}</span><strong>${playerName(p)}${
            traitBadge(p, ui.state.traits[id])
          }${profileMarkup(ui.state.profiles[id], own.forms[id])}<small>${p.rating} GAME ELO · ${
            eraLine(p)
          } · ${t.streaks[id]} CONSECUTIVE ROUNDS</small>${
            fatigueMarkup(own, id, i === 4)
          }</strong><span class="energy ${i === 4 ? 'resting' : ''}" title="${
            i === 4
              ? 'Resting'
              : `${t.streaks[id]} consecutive rounds`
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
  return `<div class="planning-note"><strong>${esc(finalRoundStakes(target))}</strong></div>`;
}

function tournamentActions(done, rows) {
  const round = ui.state.tournament.round;
  return `<section class="next-round" aria-label="${
    done ? 'Tournament result actions' : 'Next round actions'
  }"><div class="round-intro">${
    done
      ? victoryMarkup(rows, userMatch(round)) ||
        `<span class="next-round-label">TOURNAMENT COMPLETE</span><strong>${copy.tournament.finished}</strong>`
      : `<div class="next-round-label"><span class="mint-dot"></span> NEXT UP / ROUND ${
        String(round + 1).padStart(2, '0')
      }</div>${finalRoundNote(ui.state.tournament, rows)}`
  }</div><div class="round-actions">${
    done
      ? `<button class="primary-button" data-action="share">Copy result <span>↗</span></button>` +
        `<button class="secondary-button" data-action="reset">Build another team ${
          icons.spin
        }</button>`
      : `<button class="secondary-button preview-button" data-action="preview" ${
        ui.busy ? 'disabled' : ''
      }>Match sheet ↗</button><button class="primary-button" data-action="next" ${
        ui.busy ? 'disabled' : ''
      }>${
        ui.busy
          ? copy.tournament.playing
          : `Play round ${round + 1}`
      } <span>→</span></button><button class="secondary-button" data-action="reveal" ${
        ui.busy ? 'disabled' : ''
      }>${copy.reveal.choice}</button><button class="text-button board-order-button" data-action="board-order" ${
        ui.busy ? 'disabled' : ''
      }>Arrange boards ⇅</button><button class="text-button simulate-all" data-action="finish" ${
        ui.busy ? 'disabled' : ''
      }>Auto-rotate &amp; finish ↗</button>`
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
    `<div class="tournament-hero"><div class="content-wrap"><span class="eyebrow">` +
    `<span class="tiny-diamond">✦</span> ${
      done
        ? rank === 1 ? copy.tournament.honours : 'TOURNAMENT TABLE / COMPLETE'
        : `MATCH SHEETS / AFTER ROUND ${t.round} OF 11`
    }</span><h1>${esc(ui.state.teamName)}</h1>${tournamentStamp()}${rankedStamp()}<div class="tournament-hero-bottom"><p>${
      done
        ? copy.tournament.finalPlace(ordinal(rank), t.teams.length)
        : t.round
          ? copy.tournament.progress(ordinal(rank), t.round)
          : copy.tournament.beforeStart
    }</p><span class="live-tag"><i></i> ${
      done ? 'TOURNAMENT COMPLETE' : 'TOURNAMENT IN PROGRESS'
    }</span></div></div></div><div class="content-wrap tournament-content">` +
    `<section class="tournament-stats"><div><span>MATCH RECORD</span><strong>${me.w}<i>–</i>${
      me.d
    }<i>–</i>${
      me.l
    }</strong><small>WINS · DRAWS · LOSSES</small></div><div><span>${copy.tournament.position}</span><strong>${
      String(rank).padStart(2, '0')
    }<small> / ${t.teams.length}</small></strong></div><div><span>MATCH POINTS</span><strong>${me.mp}<small> / ${
      t.round * 2 || 22
    }</small></strong><small>2 FOR A WIN · 1 FOR A DRAW</small></div><div><span>BOARD POINTS</span>` +
    `<strong>${label(me.bp)}<small> / ${
      t.round * 4 || 44
    }</small></strong></div></section>${
      tournamentActions(done, rows)
    }${done ? `<div class="result-career"><button class="secondary-button" data-action="career">${copy.replay.career} ↗</button></div>${storyPanel(snapshotRun(ui.state))}` : ''}${
      eraNotice()
    }<div class="tournament-layout"><div class="tournament-main"><section class="match-panel">` +
    `<div class="match-panel-toolbar"><div class="view-tabs" role="group" aria-label="Tournament view">` +
    `<button class="${
      ui.view === 'matches' ? 'active' : ''
    }" data-action="view" data-view="matches">${copy.tournament.reports}</button><button class="${
      ui.view === 'standings' ? 'active' : ''
    }" data-action="view" data-view="standings">Full standings</button></div><div class="match-tools">` +
    `<button class="text-button" data-action="explorer">Player explorer ↗</button>` +
    `<button class="text-button" data-action="traits">Player traits ↗</button>` +
    `<button class="text-button" data-action="field">All-time field ↗</button></div></div>${
      ui.view === 'standings'
        ? standingsTable(true)
        : `<div class="round-tabs" role="group" aria-label="Select round">${
          Array.from(
            {
              length: 11,
            },
            (_, i) => {
              const m = userMatch(i + 1);
              return `<button data-action="round" data-round="${i + 1}" class="${
                round === i + 1 ? 'active' : ''
              } ${m ? (m.ourPoints > 2 ? 'won' : m.ourPoints === 2 ? 'drawn' : 'lost') : ''}" ${
                i >= t.round ? 'disabled' : ''
              }>${String(i + 1).padStart(2, '0')}<span>${
                m ? (m.ourPoints > 2 ? 'W' : m.ourPoints === 2 ? 'D' : 'L') : '·'
              }</span><span class="sr-only">${
                m
                  ? m.ourPoints > 2
                    ? ', won'
                    : m.ourPoints === 2
                      ? ', drawn'
                      : ', lost'
                  : ', unplayed'
              }</span></button>`;
            },
          ).join('')
        }</div>${matchReport(round)}`
    }</section>${
      done || ui.view === 'standings'
        ? ''
        : `<div class="mini-leaderboard"><div class="mini-leaderboard-heading"><h3>Tournament table</h3>` +
          `<button class="text-button" data-action="view" data-view="standings">All ${
            t.teams.length
          } teams ↗</button></div>${standingsTable()}</div>`
    }</div><aside class="tournament-aside">${
      tournamentSquad()
    }</aside></div><div class="reset-row"><span><span class="mint-dot"></span> ${
      done
        ? copy.tournament.finishedSave
        : copy.tournament.saved
    }</span><button class="text-button" data-action="reset">New draft ${
      icons.spin
    }</button></div></div>`
  );
}
