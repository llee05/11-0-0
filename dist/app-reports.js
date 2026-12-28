// Shared match sheets, standings and story markup for live and archived games.
import { playerName } from './player-biography.js';
import { copy } from './content.js';
import { ui } from './app-state.js';
import { esc, scoreLabel, boardReadout, label } from './app-markup.js';
import { contextLabel } from './traits.js';
import { standings } from './engine.js';
import { tournamentStory, tournamentReview, titleDetails, decidingBoard } from './tournament-story.js';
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
  const decision = decidingBoard(match);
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
          }</span><div><strong><span class="board-side">${copy.tournament.yourPlayer}</span><i class="color-dot ${white ? 'white' : 'black'}" title="${
            white ? 'White' : 'Black'
          } pieces"></i>${playerName(us)}</strong>${
            boardReadout(us, true, game.formElo)
          }</div><span class="board-score ${points === 1 ? 'win' : points === 0 ? 'loss' : ''}">${
            scoreLabel(points, 1 - points)
          }</span><div><strong><span class="board-side">${copy.tournament.opposingPlayer}</span>${playerName(other)}</strong>${
            boardReadout(other, true, game.formElo)
          }</div><small class="board-condition">${esc(contextLabel(b.context))}${
            decision?.number === i + 1 ? `<b class="board-decider ${decision.result}">${{win: copy.reveal.winsMatch, draw: copy.reveal.drawnMatch, loss: copy.reveal.losesMatch}[decision.result]}</b>` : ''
          }</small></div>`;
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

const decimal = (n) => (Math.round(n * 10) / 10).toFixed(1);
// Short notes from recorded board modifiers and results. No counterfactuals.
function reviewNotes(review) {
  const notes = copy.tournament, items = [];
  if (review.forecast) items.push(notes.forecastNote(label(review.forecast.points), decimal(review.forecast.expected)));
  const trait = review.specialist;
  items.push(trait.games ? notes.traitNote(trait.games, Math.round(trait.elo / trait.games), label(trait.points)) : notes.noTraitNote);
  const fatigue = review.fatigue;
  items.push(fatigue.games ? `${notes.fatigueNote(fatigue.games, label(fatigue.elo))} ${
    notes.fatiguePeak(fatigue.peak.player, label(fatigue.peak.fatigue), fatigue.peak.round)}` : notes.noFatigueNote);
  if (review.full.length) items.push(notes.everyRound(review.full.map(p => notes.finalLoad(p.player, p.load)).join(', ')));
  items.push(review.returns.games ? notes.returnNote(review.returns.games, label(review.returns.points)) : notes.noReturnNote);
  return items;
}

function decisiveList(run, review, archived) {
  const notes = copy.tournament;
  if (!review.decisive.length) return `<p class="planning-note">${notes.noDecisive}</p>`;
  return `<ol class="decisive-boards">${review.decisive.map(d => {
    const tags = [d.rested && notes.rested, d.specialist && notes.traitTag(label(d.trait))].filter(Boolean);
    return `<li class="${d.match}"><button data-action="${archived ? 'run-round' : 'story-round'}"${
      archived ? ` data-id="${esc(run.id)}"` : ''} data-round="${d.round}"><span class="decisive-round">${
      notes.decisiveBoard(d.round, d.board)}</span><strong>${esc(notes.decisiveResult[d.score](d.player, d.opponent))}</strong>` +
      `<small>${notes.decisiveMatch[d.match](scoreLabel(d.points, 4 - d.points))}${
        tags.length ? ` <span class="decisive-tags">${tags.map(esc).join(' · ')}</span>` : ''}</small><span class="sr-only">${
      notes.decisiveReview(d.round, d.board)}</span></button></li>`;
  }).join('')}</ol>`;
}

export function storyPanel(run, archived = false) {
  const story = tournamentStory(run),
    review = tournamentReview(run, story),
    notes = copy.tournament,
    leader = story.players[0],
    upset = story.upset,
    closest = story.closest,
    titleId = archived ? 'run-story-title' : 'story-title';
  return (
    `<section class="tournament-story" aria-labelledby="${titleId}">` +
    `<h2 id="${titleId}">${notes.summary}</h2>${archived && run.rank === 1 ?
      `<div class="round-intro">${victoryMarkup(run.standings, run.rounds.at(-1).match, true)}</div>` : ''}
    <div class="story-highlights"><article><span>${notes.topScorer}</span><strong>${
      playerName(run.squad.find(p => p.id === leader.id))
    }</strong><p>${notes.scorerLine(label(leader.points), leader.games)}</p></article>
    <article><span>${notes.upsetWin}</span><strong>${
      upset ? esc(upset.player) : notes.noUpset
    }</strong><p>${
      upset
        ? esc(notes.upsetLine(upset.round, upset.opponent, Math.round(upset.win * 100)))
        : notes.noUpsetHelp
    }</p></article>
    <article><span>${notes.closest}</span><strong>${
      scoreLabel(closest.points, 4 - closest.points)
    }</strong><p>${esc(notes.closestLine(closest.round, closest.opponent))}</p></article></div>
    <h3>${notes.rankTrail}</h3><ol class="rank-trail">${
      story.ranks
        .map(
          (r) =>
            `<li><button data-action="${archived ? 'run-round' : 'story-round'}" ${
              archived
                ? `data-id="${esc(run.id)}"`
                : ''
            } data-round="${r.round}"><span>R${r.round}</span><strong>#${
              r.rank
            }</strong><small>${r.mp} MP</small><span class="sr-only">${notes.reviewRound(r.round, r.rank, run.standings.length)}</span></button></li>`,
        )
        .join('')
    }</ol>
    <div class="report-table-wrap" tabindex="0" role="region" aria-label="${notes.scoreboardLabel}">` +
    `<table class="player-scoreboard"><caption>${notes.scoreboard}</caption><thead><tr>${
      notes.scoreboardColumns.map(name => `<th scope="col">${name}</th>`).join('')}</tr></thead><tbody>${
      story.players
        .map(
          (p) =>
            `<tr><th scope="row">${playerName(run.squad.find(e => e.id === p.id))}</th><td>${p.games}</td><td>${p.w}–${p.d}–${
              p.l
            }</td><td><strong>${label(p.points)}</strong></td><td>${
              p.expected === null ? notes.unavailable : p.expected.toFixed(2)
            }</td></tr>`,
        )
        .join('')
    }</tbody></table></div>
    <p class="planning-note">${notes.forecastHelp}</p>
    <div class="story-columns"><div class="story-review"><h3>${notes.review}</h3><ul class="review-notes">${
      reviewNotes(review).map(item => `<li>${esc(item)}</li>`).join('')
    }</ul></div><div class="story-decisive"><h3>${notes.decisiveTitle}</h3><p class="planning-note">${
      notes.decisiveHelp}</p>${decisiveList(run, review, archived)}</div></div></section>`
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
