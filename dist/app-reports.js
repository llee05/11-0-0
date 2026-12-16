// Shared match sheets, standings and story markup for live and archived games.
import { playerName } from './player-biography.js';
import { copy } from './content.js';
import { ui } from './app-state.js';
import { esc, scoreLabel, boardReadout, label } from './app-markup.js';
import { contextLabel } from './traits.js';
import { standings } from './engine.js';
import { tournamentStory, titleDetails, decidingBoard } from './tournament-story.js';
export function userMatch(round, game = ui.state) {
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
export function matchReport(round, game = ui.state) {
  const match = userMatch(round, game);
  if (!match)
    return (
      `<div class="awaiting-match"><span>♔</span><h2>${copy.tournament.awaiting}</h2>` +
      `<p>${copy.tournament.awaitingHelp}</p></div>`
    );
  const result = match.ourPoints > 2 ? 'Victory' : match.ourPoints === 2 ? 'Draw' : 'Defeat';
  return (
    `<div class="match-heading"><h2 class="match-heading-title"><span>ROUND ${
      String(round).padStart(2, '0')
    } / MATCH REPORT</span></h2><span class="result-pill ${result.toLowerCase()}">${
      result
    }</span></div><div class="match-score"><div><span class="team-emblem">✦</span><strong>${
      esc(game.teamName)
    }</strong><small>${copy.tournament.yourTeam}</small></div><strong>${
      scoreLabel(match.ourPoints, 4 - match.ourPoints)
    }</strong><div><span class="team-emblem">${esc(match.opponent.flag)}</span><strong>${
      esc(match.opponent.name)
    }</strong><small>${
      Math.round(
        match.boards.reduce((sum, b) => sum + (match.us ? b.b : b.a).baseRating, 0) / 4,
      )
    } TEAM ELO</small></div></div><div class="board-results"><div class="board-results-head">` +
    `<span>BOARD</span><span>${copy.tournament.yourPlayer}</span><span>SCORE</span><span>OPPOSITION</span></div>${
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
          } pieces"></i>${playerName(us)}</strong>${
            boardReadout(us, true, game.formElo)
          }</div><span class="board-score ${points === 1 ? 'win' : points === 0 ? 'loss' : ''}">${
            scoreLabel(points, 1 - points)
          }</span><div><strong>${playerName(other)}</strong>${
            boardReadout(other, true, game.formElo)
          }</div><small class="board-condition">${esc(contextLabel(b.context))}</small></div>`;
        })
        .join('')
    }</div>`
  );
}
export function standingsTable(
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
  }<th scope="col" class="match-points">MP</th><th scope="col">BP</th>${
    full ? '<th scope="col" class="optional">SB</th>' : ''
  }</tr></thead><tbody>${
    selected
      .map(
        (t) =>
          `<tr class="${t.id === 'YOU' ? 'you' : ''}"><td>${
            rows.indexOf(t) + 1
          }</td><th scope="row"><span class="table-flag">${esc(t.flag)}</span>${t.id!=="YOU"&&t.history?`<button class="team-roster-link" data-action="field-team" data-id="${esc(t.id)}" aria-label="${esc(copy.difficulty.rosterLabel(t.name))}">${esc(t.name)}</button>`:esc(t.name)}${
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
          }<td class="match-points"><b>${t.mp}</b></td><td>${label(t.bp)}</td>${
            full
              ? `<td class="optional">${label(t.sb)}</td>`
              : ''
          }</tr>`,
      )
      .join('')
  }</tbody></table>`;
}
export function victoryMarkup(rows, lastMatch, archived = false) {
  const title = titleDetails(rows), notes = copy.tournament;
  if (!title) return '';
  const scores = title.breaker && title.breaker !== 'id' ?
    notes.tiebreakScores(label(title.first), label(title.second)) : '';
  const margin = title.margin ? notes.margin(title.margin, title.runnerUp) :
    notes.titleTie(title.runnerUp, notes.tiebreakNames[title.breaker], scores);
  let finish = '';
  if (title.perfect) {
    const {number} = decidingBoard(lastMatch), board = lastMatch.boards[number - 1];
    const player = lastMatch.a === 'YOU' ? board.a : board.b;
    finish = notes.clincher(player.name, number, board.score === 0.5);
  }
  const heading = title.perfect ? notes.perfectHonours : notes.honours;
  return `<div class="title-result${title.perfect ? ' perfect-result' : ''}${archived ? ' archived-title' : ''}">
    <span aria-hidden="true" class="title-mark">♔</span>
    <div><span class="next-round-label">${heading}</span>
      <strong>${title.perfect ? notes.perfect : notes.champion}</strong>
      <div class="planning-note">${finish ? `<span>${esc(finish)}</span> ` : ''}${esc(margin)}</div>
    </div></div>`;
}

export function storyPanel(run, archived = false) {
  const story = tournamentStory(run),
    leader = story.players[0],
    upset = story.upset,
    closest = story.closest;
  return (
    `<section class="tournament-story" aria-label="Tournament story">` +
    `<h2>${copy.tournament.summary}</h2>${archived && run.rank === 1 ?
      `<div class="round-intro">${victoryMarkup(run.standings, run.rounds.at(-1).match, true)}</div>` : ''}
    <div class="story-highlights"><article><span>TOP SCORER</span><strong>${
      playerName(run.squad.find(p => p.id === leader.id))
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
            }</strong><small>${r.mp} MP</small><span class="sr-only">${copy.tournament.reviewRound(r.round, r.rank, run.standings.length)}</span></button></li>`,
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
            `<tr><th scope="row">${playerName(run.squad.find(e => e.id === p.id))}</th><td>${p.games}</td><td>${p.w}–${p.d}–${
              p.l
            }</td><td><strong>${label(p.points)}</strong></td><td>${
              p.expected === null ? 'Unavailable' : p.expected.toFixed(2)
            }</td></tr>`,
        )
        .join('')
    }</tbody></table></div>
    <p class="planning-note">${copy.tournament.forecastHelp}</p></section>`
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
