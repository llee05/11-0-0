// Independent Best-run browsing; no active-game mutations or browser storage.
import {difficultySelect,recordsDifficulty} from './app-replay.js';
import {difficultyId} from './tournament-difficulties.js';
import { playerName } from './player-biography.js';
import { copy } from './content.js';
import { ui } from './app-state.js';
import { modal } from './app-ui.js';
import {
  esc,
  scoreLabel,
  label,
  traitBadge,
  profileMarkup,
  eraLine,
  playerOrigin,
} from './app-markup.js';
import { matchReport, standingsTable, storyPanel, ordinal } from './app-reports.js';
import { formLabel } from './player-profile.js';
const runDate = (run) =>
  new Date(run.completedAt).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
export function runHistory() {
  const difficulty=recordsDifficulty(), runs=ui.bestRuns.filter(run=>difficultyId(run.difficulty)===difficulty);
  modal(
    `<h2 id="dialog-title">Best runs</h2>${difficultySelect("history-difficulty",difficulty)}` +
      `<p class="dialog-lead">${copy.tournament.historyHelp}</p>${
        ui.historyNotice
          ? `<p role="status">${esc(ui.historyNotice)}</p>`
          : ''
      }<div class="run-compare-entry"><button class="secondary-button" data-action="compare-runs"${ui.bestRuns.length < 2 ? ' disabled aria-describedby="compare-runs-help"' : ''}>${copy.runComparison.title}</button>${ui.bestRuns.length < 2 ? `<p id="compare-runs-help">${copy.runComparison.needTwo}</p>` : ''}</div><div class="run-list">${
        runs.length
          ? runs
              .map(
                (run, i) =>
                  `<article class="run-card"><div class="run-card-heading"><span class="run-place">0${
                    i + 1
                  }</span><div><h3>${esc(run.teamName)}</h3><p>${
                    run.ratingRules ? 'Era-balanced ratings' : 'Original source ratings'
                  } · Recorded ${esc(runDate(run))} · ${
                    copy.difficulty.names[difficultyId(run.difficulty)] + ' · ' + (run.mode === 'expert' ? 'Expert' : 'Classic') + ' · ' + copy.replay.formats[run.format ?? 'swiss']
                  }</p></div><strong class="run-record">${run.summary.w}–${run.summary.d}–${
                    run.summary.l
                  }<small>WINS · DRAWS · LOSSES</small></strong></div><p class="run-card-score">${
                    ordinal(run.rank)
                  } / ${run.standings.length} · ${run.summary.mp} match points · ${
                    label(run.summary.bp)
                  } board points</p><p class="run-card-squad">${
                    run.squad.map((p) => playerName(p)).join(' · ')
                  }</p><button class="secondary-button" data-action="run-details" data-id="${
                    esc(run.id)
                  }">View tournament <span aria-hidden="true">↗</span><span class="sr-only">: ${
                    esc(run.teamName)
                  }</span></button></article>`,
              )
              .join('')
          : `<div class="run-empty"><span aria-hidden="true">♔</span><h3>${copy.tournament.noHistory}</h3>` +
            `<p>${copy.tournament.noHistoryHelp}</p></div>`
      }</div><button class="primary-button" data-action="close">Back to the game →</button>`,
  );
}
function runSquad(run) {
  return (
    `<p class="dialog-lead">The five players from this run, in their final lineup. Profiles show starting ` +
    `form; final readiness and individual scores appear below.</p><div class="team-profiles">${
      run.squad
        .map((p, i) => {
          const scores = run.rounds.flatMap((r) =>
            r.match.boards.flatMap((b) =>
              b.a.id === p.id ? [b.score] : b.b.id === p.id ? [1 - b.score] : [],
            ),
          );
          return `<article><strong>${esc(p.flag)} ${playerName(p)}</strong><small>${
            i === 4
              ? 'Final reserve'
              : `Final board ${i + 1}`
          } · ${esc(playerOrigin(p))} ${p.year} · ${p.rating} ${
            run.ratingRules ? 'GAME' : 'SOURCE'
          } ELO${
            run.ratingRules
              ? ` · ${eraLine(p)}`
              : ''
          }</small>${traitBadge(p, p.trait)}${
            profileMarkup(p.profile, p.profile.form, false, run.formElo)
          }<p>${label(scores.reduce((sum, score) => sum + score, 0))} / ${
            scores.length
          } board points · ${scores.filter((s) => s === 1).length} wins, ${
            scores.filter((s) => s === 0.5).length
          } draws, ${scores.filter((s) => s === 0).length} losses</p><p>Final form: ${
            formLabel(p.form)
          } · Final fatigue load: ${p.load}/100</p><a href="${
            esc(p.source.url)
          }" target="_blank" rel="noopener">Rating source · ${esc(p.source.date)} ↗</a></article>`;
        })
        .join('')
    }</div>`
  );
}
export function runDetails(id) {
  const run = ui.bestRuns.find((run) => run.id === id);
  if (!run) return;
  const game = {
    teamName: run.teamName,
    formElo: run.formElo,
    tournament: {
      teams: run.standings,
      rounds: run.rounds.map((round) => [round.match]),
    },
  };
  const round = run.rounds[ui.runRound - 1],
    team = (id) => run.standings.find((team) => team.id === id);
  modal(
    `<div class="run-detail"><button class="text-button" data-action="export-run" data-id="${
      esc(run.id)
    }">Download this report ↓</button>` +
      `<button class="text-button" data-action="history">← Best runs</button>` +
      (ui.bestRuns.length > 1 ? `<button class="text-button" data-action="compare-runs" data-id="${esc(run.id)}">${copy.runComparison.title}</button>` : '') +
      `<button class="text-button" data-action="result-card" data-id="${esc(run.id)}">${copy.resultCard.open} ↗</button>` +
      `<span class="section-number">COMPLETED OLYMPIAD / ${
        run.mode === 'expert' ? 'EXPERT' : 'CLASSIC'
      }</span><h2 id="dialog-title">${esc(run.teamName)}</h2><p class="dialog-lead">${
        run.ratingRules ? 'Era-balanced ratings' : 'Original source ratings'
      } · ${copy.difficulty.names[difficultyId(run.difficulty)]} · ${copy.replay.formats[run.format ?? 'swiss']} · Recorded ${esc(runDate(run))} · ${ordinal(run.rank)} of ${
        run.standings.length
      } · ${run.summary.w}–${run.summary.d}–${
        run.summary.l
      }</p><div class="run-metrics"><div><span>MATCH POINTS</span><strong>${
        run.summary.mp
      } / 22</strong></div><div><span>BOARD POINTS</span><strong>${
        label(run.summary.bp)
      } / 44</strong></div><div><span>SONNEBORN–BERGER</span><strong>${
        label(run.summary.sb)
      }</strong></div></div><div class="view-tabs run-view-tabs" role="group" aria-label="Saved tournament ` +
      `view">${
        [
          ['matches', copy.tournament.archivedReports],
          ['story', copy.tournament.archivedSummary],
          ['standings', 'Final standings'],
          ['squad', 'Your squad'],
        ]
          .map(
            ([view, label]) =>
              `<button data-action="run-view" data-id="${esc(run.id)}" data-view="${view}" class="${
                ui.runView === view ? 'active' : ''
              }" aria-pressed="${ui.runView === view}">${label}</button>`,
          )
          .join('')
      }</div>${
        ui.runView === 'story'
          ? storyPanel(run, true)
          : ui.runView === 'standings'
            ? standingsTable(
                true,
                run.standings,
                run.rounds.map((round) => round.matches),
              )
            : ui.runView === 'squad'
              ? runSquad(run)
              : `<div class="round-tabs" role="group" aria-label="Select saved round">${
                run.rounds
                  .map((r, i) => {
                    const points = r.match.a === 'YOU' ? r.match.points : 4 - r.match.points;
                    return `<button data-action="run-round" data-id="${esc(run.id)}" data-round="${i + 1}" class="${
                      ui.runRound === i + 1 ? 'active' : ''
                    } ${points > 2 ? 'won' : points === 2 ? 'drawn' : 'lost'}" aria-pressed="${
                      ui.runRound === i + 1
                    }">${String(i + 1).padStart(2, '0')}<span>${
                      points > 2 ? 'W' : points === 2 ? 'D' : 'L'
                    }</span><span class="sr-only">, ${
                      points > 2 ? 'won' : points === 2 ? 'drawn' : 'lost'
                    }</span></button>`;
                  })
                  .join('')
              }</div>${
                matchReport(ui.runRound, game)
              }<details class="run-fixtures"><summary>All ${
                round.matches.length
              } matches in round ${ui.runRound}</summary>${
                round.matches
                  .map(
                    (m) =>
                      `<div><span>${esc(team(m.a).flag)} ${esc(team(m.a).name)}</span><strong>${
                        scoreLabel(m.points, 4 - m.points)
                      }</strong><span>${esc(team(m.b).flag)} ${esc(team(m.b).name)}</span></div>`,
                  )
                  .join('')
              }</details>`
      }<button class="primary-button" data-action="close">Back to the game →</button></div>`,
    true,
  );
}
