// Tournament views, match reports and independent best-run reports.
import { ui } from './app-state.js';
import {
  esc,
  scoreLabel,
  boardReadout,
  label,
  icons,
  traitBadge,
  profileMarkup,
  eraLine,
  fatigueMarkup,
  eraNotice,
  modal,
  playerOrigin,
} from './app-ui.js';
import { contextLabel } from './traits.js';
import { standings, playerById } from './engine.js';
import { snapshotRun } from './run-history.js';
import { tournamentStory } from './tournament-story.js';
import { formLabel } from './player-profile.js';
function userMatch(round, game = ui.state) {
  const m = game.tournament.rounds[round - 1]?.find((m) => m.a === 'YOU' || m.b === 'YOU');
  if (!m) return null;
  const us = m.a === 'YOU';
  return {
    ...m,
    us,
    ourPoints: us ? m.points : 4 - m.points,
    opponent: game.tournament.teams.find((t) => t.id === (us ? m.b : m.a)),
  };
}
function matchDetails(round, game = ui.state) {
  const match = userMatch(round, game);
  if (!match)
    return (
      `<div class="awaiting-match"><span>♔</span><h2>Your Olympiad starts here.</h2>` +
      `<p>Play the first round to meet your opening opponent.</p></div>`
    );
  const result = match.ourPoints > 2 ? 'Victory' : match.ourPoints === 2 ? 'Draw' : 'Defeat';
  return (
    `<div class="match-heading"><h2 class="match-heading-title"><span>ROUND ${
      String(round).padStart(2, '0')
    } / MATCH REPORT</span></h2><span class="result-pill ${result.toLowerCase()}">${
      result
    }</span></div><div class="match-score"><div><span class="team-emblem">✦</span><strong>${
      esc(game.teamName)
    }</strong><small>YOUR FANTASY TEAM</small></div><strong>${
      scoreLabel(match.ourPoints, 4 - match.ourPoints)
    }</strong><div><span class="team-emblem">${esc(match.opponent.flag)}</span><strong>${
      esc(match.opponent.name)
    }</strong><small>${
      Math.round(
        match.boards.reduce((sum, b) => sum + (match.us ? b.b : b.a).baseRating, 0) / 4,
      )
    } TEAM ELO</small></div></div><div class="board-results"><div class="board-results-head">` +
    `<span>BOARD</span><span>YOUR GRANDMASTER</span><span>SCORE</span><span>OPPOSITION</span></div>${
      match.boards
        .map((b, i) => {
          const us = match.us ? b.a : b.b,
            other = match.us ? b.b : b.a,
            points = match.us ? b.score : 1 - b.score,
            white = match.us ? b.white : !b.white;
          return `<div class="board-result"><span class="board-number">0${
            i + 1
          }</span><div><strong><i class="color-dot ${white ? 'white' : 'black'}" title="${
            white ? 'White' : 'Black'
          } pieces"></i>${esc(us.name)}</strong>${
            boardReadout(us, true, game.formElo)
          }</div><span class="board-score ${points === 1 ? 'win' : points === 0 ? 'loss' : ''}">${
            scoreLabel(points, 1 - points)
          }</span><div><strong>${esc(other.name.replace(' · board', ' · #'))}</strong>${
            boardReadout(other, true, game.formElo)
          }</div><small class="board-condition">${esc(contextLabel(b.context))}</small></div>`;
        })
        .join('')
    }</div>`
  );
}
function table(
  full = false,
  rows = standings(ui.state.tournament),
  rounds = ui.state.tournament.rounds,
) {
  const me = rows.findIndex((t) => t.id === 'YOU');
  let selected = full ? rows : rows.slice(0, 5);
  if (!full && me >= 5) selected = [...selected, rows[me]];
  const shownRounds = full
    ? Array.from(
        {
          length: Math.min(4, rounds.length),
        },
        (_, i) => rounds.length - Math.min(4, rounds.length) + i,
      )
    : [];
  return `<table class="crosstable"><caption>${
    full
      ? `All ${rows.length} teams. ${
        shownRounds.length
          ? 'Latest round scores: opponent’s current place above board points. '
          : ''
      }`
      : ''
  }MP = match points · BP = board points${
    full ? ' · SB = Sonneborn–Berger' : ''
  }</caption><thead><tr><th scope="col">#</th><th scope="col" class="team-column">Team</th>${
    shownRounds
      .map(
        (i) =>
          `<th scope="col">R${i + 1}</th>`,
      )
      .join('')
  }<th scope="col">MP</th><th scope="col">BP</th>${
    full ? '<th scope="col" class="optional">SB</th>' : ''
  }</tr></thead><tbody>${
    selected
      .map(
        (t) =>
          `<tr class="${t.id === 'YOU' ? 'you' : ''}"><td>${
            rows.indexOf(t) + 1
          }</td><th scope="row"><span class="table-flag">${esc(t.flag)}</span>${esc(t.name)}${
            t.id === 'YOU' ? '<small>Your team</small>' : ''
          }</th>${
            shownRounds
              .map((i) => {
                const match = rounds[i].find((m) => m.a === t.id || m.b === t.id);
                if (!match) return '<td>—</td>';
                const opponent = rows.find((o) => o.id === (match.a === t.id ? match.b : match.a)),
                  points = match.a === t.id ? match.points : 4 - match.points;
                return `<td class="round-cell" aria-label="${esc(opponent?.name || 'Opponent')}, ${
                  label(points)
                } board points, ${points > 2 ? 'win' : points === 2 ? 'draw' : 'loss'}"><sup>${
                  opponent ? rows.indexOf(opponent) + 1 : '—'
                }</sup><b>${label(points)}</b></td>`;
              })
              .join('')
          }<td><b>${t.mp}</b></td><td>${label(t.bp)}</td>${
            full
              ? `<td class="optional">${label(t.sb)}</td>`
              : ''
          }</tr>`,
      )
      .join('')
  }</tbody></table>`;
}
function tournamentSquad() {
  const t = ui.state.tournament,
    own = t.teams.find((team) => team.id === 'YOU');
  return (
    `<div class="live-squad"><div class="live-squad-title">` +
    `<span class="section-number">YOUR MATCHDAY FIVE</span>` +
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
          }</span><span>${p.flag}</span><strong>${esc(p.name)}${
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
function tournamentActions(done, rank, perfect) {
  const round = ui.state.tournament.round;
  return `<section class="next-round" aria-label="${
    done ? 'Tournament result actions' : 'Next round actions'
  }"><div class="round-intro">${
    done
      ? `<span class="next-round-label">TOURNAMENT COMPLETE</span><strong>${
        perfect
          ? '11–0–0. Legendary.'
          : rank === 1
            ? 'Gold looks good on you.'
            : 'The next run could be the one.'
      }</strong>`
      : `<div class="next-round-label"><span class="mint-dot"></span> NEXT UP / ROUND ${
        String(round + 1).padStart(2, '0')
      }</div><p>${
        round === 0
          ? 'The first move is yours.'
          : round === 10
            ? 'One last round. Make it count.'
            : 'New round. New opponent.'
      }</p>`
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
          ? 'Playing the boards…'
          : `Play round ${round + 1}`
      } <span>→</span></button><button class="text-button board-order-button" data-action="board-order" ${
        ui.busy ? 'disabled' : ''
      }>Arrange boards ⇅</button><button class="text-button simulate-all" data-action="finish" ${
        ui.busy ? 'disabled' : ''
      }>Auto-rotate &amp; finish ↗</button>`
  }</div></section>`;
}
export function renderTournament() {
  const t = ui.state.tournament,
    done = ui.state.phase === 'results',
    me = t.teams.find((x) => x.id === 'YOU'),
    rank = standings(t).findIndex((x) => x.id === 'YOU') + 1,
    perfect = me.w === 11;
  const round = ui.selectedRound || t.round;
  return (
    `<div class="tournament-hero"><div class="content-wrap"><span class="eyebrow">` +
    `<span class="tiny-diamond">✦</span> ${
      done
        ? 'TOURNAMENT TABLE / COMPLETE'
        : `MATCH SHEETS / AFTER ROUND ${t.round} OF 11`
    }</span><h1>${esc(ui.state.teamName)}</h1><div class="tournament-hero-bottom"><p>${
      done
        ? `${ordinal(rank)} of ${t.teams.length}. ${
          perfect ? 'Eleven wins entered in the book.' : 'The final scores are in.'
        }`
        : t.round
          ? `${t.round} rounds in. ${11 - t.round} to go. ${ordinal(rank)} place.`
          : 'Round one ahead. Check the boards, then start the clocks.'
    }</p><span class="live-tag"><i></i> ${
      done ? 'TOURNAMENT COMPLETE' : 'TOURNAMENT IN PROGRESS'
    }</span></div></div></div><div class="content-wrap tournament-content">` +
    `<section class="tournament-stats"><div><span>MATCH RECORD</span><strong>${me.w}<i>–</i>${
      me.d
    }<i>–</i>${
      me.l
    }</strong><small>WINS · DRAWS · LOSSES</small></div><div><span>WORLD RANK</span><strong>${
      String(rank).padStart(2, '0')
    }<small> / ${t.teams.length}</small></strong><small>${
      rank <= 3 ? 'PODIUM POSITION' : 'KEEP CLIMBING'
    }</small></div><div><span>MATCH POINTS</span><strong>${me.mp}<small> / ${
      t.round * 2 || 22
    }</small></strong><small>2 FOR A WIN · 1 FOR A DRAW</small></div><div><span>BOARD POINTS</span>` +
    `<strong>${label(me.bp)}<small> / ${
      t.round * 4 || 44
    }</small></strong><small>EVERY BOARD COUNTS</small></div></section>${
      tournamentActions(done, rank, perfect)
    }${done ? storyPanel(snapshotRun(ui.state)) : ''}${
      eraNotice()
    }<div class="tournament-layout"><div class="tournament-main"><section class="match-panel">` +
    `<div class="match-panel-toolbar"><div class="view-tabs" role="group" aria-label="Tournament view">` +
    `<button class="${
      ui.view === 'matches' ? 'active' : ''
    }" data-action="view" data-view="matches">My results so far</button><button class="${
      ui.view === 'standings' ? 'active' : ''
    }" data-action="view" data-view="standings">Full standings</button></div><div class="match-tools">` +
    `<button class="text-button" data-action="explorer">Player explorer ↗</button>` +
    `<button class="text-button" data-action="traits">Player traits ↗</button>` +
    `<button class="text-button" data-action="field">All-time field ↗</button></div></div>${
      ui.view === 'standings'
        ? table(true)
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
        }</div>${matchDetails(round)}`
    }</section>${
      done || ui.view === 'standings'
        ? ''
        : `<div class="mini-leaderboard"><div class="mini-leaderboard-heading"><h3>Tournament table</h3>` +
          `<button class="text-button" data-action="view" data-view="standings">All ${
            t.teams.length
          } teams ↗</button></div>${table()}</div>`
    }</div><aside class="tournament-aside">${
      tournamentSquad()
    }</aside></div><div class="reset-row"><span><span class="mint-dot"></span> ${
      done
        ? 'Game ratings and simulated results. Your own alternate chess universe.'
        : 'Progress saved. Rotate your reserve to manage player fatigue.'
    }</span><button class="text-button" data-action="reset">New draft ${
      icons.spin
    }</button></div></div>`
  );
}
function storyPanel(run, archived = false) {
  const story = tournamentStory(run),
    leader = story.players[0],
    upset = story.upset,
    closest = story.closest;
  return (
    `<section class="tournament-story" aria-label="Tournament story">` +
    `<span class="section-number">ELEVEN ROUNDS. YOUR STORY.</span>` +
    `<h2>A team effort.</h2>
    <div class="story-highlights"><article><span>TOP SCORER</span><strong>${
      esc(leader.name)
    }</strong><p>${label(leader.points)} points from ${leader.games} games</p></article>
    <article><span>BIGGEST UPSET WIN</span><strong>${
      upset ? esc(upset.player) : 'No underdog wins'
    }</strong><p>${
      upset
        ? `Round ${upset.round} vs ${esc(upset.opponent)} · ${
          Math.round(upset.win * 100)
        }% pre-match win chance`
        : 'Your board wins came with at least equal expected chances.'
    }</p></article>
    <article><span>CLOSEST MATCH</span><strong>${
      scoreLabel(closest.points, 4 - closest.points)
    }</strong><p>Round ${closest.round} vs ${esc(closest.opponent)}</p></article></div>
    <h3>Your place after each round</h3><ol class="rank-trail">${
      story.ranks
        .map(
          (r) =>
            `<li><button data-action="${archived ? 'run-round' : 'story-round'}" ${
              archived
                ? `data-id="${esc(run.id)}"`
                : ''
            } data-round="${r.round}"><span>R${r.round}</span><strong>#${
              r.rank
            }</strong><small>${r.mp} MP</small><span class="sr-only"> — review round ${
              r.round
            }, ranked ${r.rank} of ${run.standings.length}</span></button></li>`,
        )
        .join('')
    }</ol>
    <div class="report-table-wrap" tabindex="0" role="region" aria-label="Player scoreboard">` +
    `<table class="player-scoreboard"><caption>Your five · individual board scores</caption><thead><tr>` +
    `<th scope="col">Player</th><th scope="col">Games</th><th scope="col">W–D–L</th>` +
    `<th scope="col">Points</th><th scope="col">Forecast total</th></tr></thead><tbody>${
      story.players
        .map(
          (p) =>
            `<tr><th scope="row">${esc(p.name)}</th><td>${p.games}</td><td>${p.w}–${p.d}–${
              p.l
            }</td><td><strong>${label(p.points)}</strong></td><td>${
              p.expected === null ? 'Unavailable' : p.expected.toFixed(2)
            }</td></tr>`,
        )
        .join('')
    }</tbody></table></div>
    <p class="planning-note">Forecast totals sum the expectations on boards ` +
    `actually played. Opponents and form adapt to results along the Swiss path; these are diagnostics, ` +
    `not unconditional tournament expectations. Equal highlights keep the earlier round.</p></section>`
  );
}
export function ordinal(n) {
  return `${n}${
    n % 100 >= 11 && n % 100 <= 13
      ? 'th'
      : {
          1: 'st',
          2: 'nd',
          3: 'rd',
        }[n % 10] || 'th'
  }`;
}
const runDate = (run) =>
  new Date(run.completedAt).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
export function runHistory() {
  modal(
    `<span class="section-number">YOUR PERSONAL RECORDS</span><h2 id="dialog-title">Best runs</h2>` +
      `<p class="dialog-lead">Your best completed Olympiads, saved in this browser across new drafts. ` +
      `Ranked by match points, then wins, finishing place, Sonneborn–Berger and board points. Exact ties ` +
      `keep the earlier record.</p>${
        ui.historyNotice
          ? `<p role="status">${esc(ui.historyNotice)}</p>`
          : ''
      }<div class="run-list">${
        ui.bestRuns.length
          ? ui.bestRuns
              .map(
                (run, i) =>
                  `<article class="run-card"><div class="run-card-heading"><span class="run-place">0${
                    i + 1
                  }</span><div><h3>${esc(run.teamName)}</h3><p>${
                    run.ratingRules ? 'Era-balanced ratings' : 'Original source ratings'
                  } · Recorded ${esc(runDate(run))} · ${
                    run.mode === 'expert' ? 'Expert' : 'Classic'
                  }</p></div><strong class="run-record">${run.summary.w}–${run.summary.d}–${
                    run.summary.l
                  }<small>WINS · DRAWS · LOSSES</small></strong></div><p class="run-card-score">${
                    ordinal(run.rank)
                  } / ${run.standings.length} · ${run.summary.mp} match points · ${
                    label(run.summary.bp)
                  } board points</p><p class="run-card-squad">${
                    run.squad.map((p) => esc(p.name)).join(' · ')
                  }</p><button class="secondary-button" data-action="run-details" data-id="${
                    esc(run.id)
                  }">View tournament <span aria-hidden="true">↗</span><span class="sr-only">: ${
                    esc(run.teamName)
                  }</span></button></article>`,
              )
              .join('')
          : '<div class="run-empty"><span aria-hidden="true">♔</span><h3>Your first record is waiting.</h3>' +
            '<p>Complete all eleven rounds, manually or with Quick sim. Your three best results and their ' +
            'tournament details will appear here.</p></div>'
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
          return `<article><strong>${esc(p.flag)} ${esc(p.name)}</strong><small>${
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
      `<span class="section-number">COMPLETED OLYMPIAD / ${
        run.mode === 'expert' ? 'EXPERT' : 'CLASSIC'
      }</span><h2 id="dialog-title">${esc(run.teamName)}</h2><p class="dialog-lead">${
        run.ratingRules ? 'Era-balanced ratings' : 'Original source ratings'
      } · Recorded ${esc(runDate(run))} · ${ordinal(run.rank)} of ${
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
          ['matches', 'My results so far'],
          ['story', 'Tournament story'],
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
            ? table(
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
                matchDetails(ui.runRound, game)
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
