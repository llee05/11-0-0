import {rankedStamp} from './app-leaderboard.js';
import {replayControls} from './app-replay.js';
import { playerName } from './player-biography.js';
// Draft cards, squad registration and offer comparisons.
import { copy } from './content.js';
import { ui } from './app-state.js';
import {
  nationById,
  playerById,
  initialState,
  average,
  canDraft,
  draftValue,
  CATALOGUE,
} from './engine.js';
import { modal } from './app-ui.js';
import {
  count,
  esc,
  offerPeriod,
  icons,
  pieces,
  playerOrigin,
  rating,
  traitBadge,
  profileMarkup,
  eraLine,
  signed,
  revealed,
  eraNotice,
} from './app-markup.js';
import { traitById } from './traits.js';
import { SWINGS, FORM_ELO } from './player-profile.js';
import { candidateFit, squadFit } from './squad-strategy.js';

function fitNotes(trait, profile, available = true, squad = ui.state.squad) {
  const notes = copy.strategy, fit = candidateFit(trait, profile, squad, ui.state.traits, ui.state.profiles);
  const conditions = ids => ids.map(id => notes.conditions[id]).join(', ');
  const targets = ids => ids.map(id => notes.targets[id]).join(', ');
  return `<span class="draft-fit">${[
    fit.conditions.length ? notes.preferred(conditions(fit.conditions)) : notes.steady,
    ...(available && squad.some(Boolean) ? [fit.adds.length ? notes.adds(conditions(fit.adds)) : fit.conditions.length ? notes.shares : ''] : []),
    fit.counters.length ? notes.counters(targets(fit.counters)) : '',
    available && squad.some(Boolean) && fit.addsCounters.length ? notes.addsCounters(targets(fit.addsCounters)) : '',
    fit.cautions.length ? notes.cautions(targets(fit.cautions)) : '',
  ].filter(Boolean).map(text => `<span>${esc(text)}</span>`).join('')}</span>`;
}

function squadOptions() {
  const notes = copy.strategy, state = ui.state,
    fit = squadFit(state.squad, state.traits, state.profiles), reserve = state.squad[4];
  const rows = Object.entries(notes.conditions).map(([key, label]) => {
    const players = fit.filter(p => p.conditions.includes(key));
    return players.length ? `<div><dt>${label}</dt><dd>${players.map(p => `${esc(playerById(p.id).name)}${p.id === reserve ? ` (${notes.reserveRole})` : ''}`).join(', ')}</dd></div>` : '';
  }).join('');
  const counters = Object.entries(notes.targets).map(([key, label]) => {
    const players = fit.filter(p => p.counters.includes(key));
    return players.length ? `<div><dt>${esc(label)}</dt><dd>${players.map(p => `${esc(playerById(p.id).name)}${p.id === reserve ? ` (${notes.reserveRole})` : ''}`).join(', ')}</dd></div>` : '';
  }).join('');
  return `<aside class="squad-options"><h3>${notes.title}</h3><p>${notes.help}</p>${
    fit.length ? `<dl>${rows || `<div><dd>${notes.noSpecialty}</dd></div>`}</dl>` : `<p>${notes.empty}</p>`
  }${counters ? `<h4>${notes.matchup}</h4><dl>${counters}</dl>` : ''}${reserve ? `<h4>${notes.reserve}</h4><p>${notes.reserveHelp}</p>${
    fitNotes(state.traits[reserve], state.profiles[reserve], true, state.squad.slice(0, 4))
  }<p>${notes.workload(14 - state.profiles[reserve].stamina)}</p>` : ''}</aside>`;
}
function hero() {
  const nation = ui.state.offer ? nationById(ui.state.offer.nation) : null;
  return `<section class="hero"><div class="edition-line"><span>TEAM SELECTION / PICK ${
    Math.min(5, count() + 1)
  } OF 5</span><span>THE FANTASY CHESS OLYMPIAD</span></div><div class="hero-copy"><h1>${
    count() === 5
      ? 'Team registration'
      : nation
        ? `${esc(nation.name)}, ${esc(offerPeriod(nation))}`
        : copy.draft.heading
  }</h1></div></section>`;
}
function squadSlot(id, i) {
  const p = playerById(id);
  return `<div class="squad-slot ${p ? 'filled' : ''} ${
    ui.selectedSlot === i && ui.state.phase === 'draft' ? 'selected' : ''
  } ${ui.swapSlot === i ? 'swap-selected' : ''} ${
    i === 4 ? 'reserve-slot' : ''
  }" ><button class="slot-label slot-control" data-action="slot" data-slot="${i}" aria-pressed="${
    ui.selectedSlot === i && ui.state.phase === 'draft'
  }" ${p ? 'title="Click to swap positions"' : ''}>${
    i === 4
      ? 'THE RESERVE'
      : `BOARD 0${i + 1}`
  } ${p ? '<span class="slot-status" aria-hidden="true">●</span>' : ''}</button>${
    p
      ? `<span class="piece-token" aria-hidden="true">${
        icons[pieces[i]]
      }</span><span class="slot-player">${playerName(p)}</span><span class="slot-meta">${p.flag} ${
        playerOrigin(p)
      } ${p.year} <b>·</b> ${rating(p)}</span>${traitBadge(p, ui.state.traits[p.id])}${
        profileMarkup(ui.state.profiles[p.id], ui.state.profiles[p.id].form, true)
      }`
      : `<span class="empty-piece" aria-hidden="true">${
        icons[pieces[i]]
      }</span><span class="slot-empty">${
        i === 4 ? 'reserve' : 'name'
      }</span><span class="slot-plus" aria-hidden="true">+</span>`
  }</div>`;
}
function squadPanel() {
  const complete = count() === 5;
  return (
    `<section class="squad-panel"><div class="panel-title"><div>` +
    `<span class="section-number">02 / TEAM REGISTRATION</span><h2>Team registration</h2></div>` +
    `<button class="text-button on-dark" data-action="team-name" aria-label="${
      esc(ui.state.teamName)
    }${copy.draft.rename}">${
      count() || ui.state.teamName !== initialState().teamName
        ? esc(ui.state.teamName)
        : 'Name your team'
    } <span aria-hidden="true">✎</span></button></div><div class="board-surface">` +
    `<div class="board-coordinate coordinate-top">a <span>b</span> c <span>d</span> e <span>f</span> g ` +
    `<span>h</span></div><div class="squad-grid">${
      ui.state.squad.slice(0, 4).map(squadSlot).join('')
    }</div><div class="reserve-row">${
      squadSlot(ui.state.squad[4], 4)
    }</div>` +
    `<div class="board-coordinate coordinate-bottom">a <span>b</span> c <span>d</span> e <span>f</span> g ` +
    `<span>h</span></div></div><div class="squad-summary"><div>` +
    `<span class="mini-label">PLAYERS DRAFTED</span><strong>${
      count()
    }<small> / 5</small></strong></div><div><span class="mini-label">TEAM RATING</span><strong>${
      count()
        ? ui.state.mode === 'expert'
          ? '????'
          : average(ui.state.squad.slice(0, 4))
        : '—'
    }<small> ELO</small></strong></div></div>${squadOptions()}<div class="squad-profiles">` +
    `<button class="text-button on-dark" data-action="profiles" ${
      count() ? '' : 'disabled'
    }>Team profiles ↗</button></div><div class="squad-panel-bottom"><span><span class="mint-dot"></span> ${
      complete
        ? copy.draft.complete
        : copy.draft.emptySlot
    }</span><button class="text-button on-dark" data-action="sort">Order by rating ${
      icons.spin
    }</button></div></section>`
  );
}
export function compareDraft() {
  if (ui.state.phase !== 'draft' || !ui.state.offer) return;
  const offer = ui.state.offer,
    classic = ui.state.mode === 'classic';
  const values = classic
    ? offer.players
        .filter((id) => canDraft(playerById(id), ui.state.squad))
        .map((id) => draftValue(playerById(id), offer.traits[id], offer.profiles[id]))
    : [];
  const best = Math.max(...values);
  modal(
    `<h2 id="dialog-title">${copy.draft.compare}</h2>
    <div class="comparison-grid">${
        offer.players
          .map((id) => {
            const p = playerById(id),
              profile = offer.profiles[id],
              trait = offer.traits[id],
              available = canDraft(p, ui.state.squad);
            const value = classic ? draftValue(p, trait, profile) : null;
            return (
              `<article class="comparison-card"><span class="section-number">#${p.rank} · ${
                esc(playerOrigin(p))
              } ${p.year}${available ? '' : ' · ALREADY DRAFTED'}</span><h3>${playerName(p, true)}</h3>
        ${
                classic
                  ? `<p><strong>${p.rating}</strong> game Elo · ${
                    eraLine(p)
                  }</p><p class="comparison-outlook"><strong>${
                    (value * 100).toFixed(1)
                  }%</strong> reference board score${
                    available && Math.abs(value - best) < 1e-12 ? ` · ${copy.draft.bestEstimate}` : ''
                  }</p>`
                  : '<p class="comparison-outlook">Expert · ratings and rating-derived estimates hidden</p>'
              }
        ${traitBadge(p, trait)}<p>${
                esc(traitById(trait)?.description || 'No trait modifier.')
              }</p>${profileMarkup(profile)}
        <dl><div><dt>Workload per game</dt><dd>+${
                14 - profile.stamina
              } load</dd></div><div><dt>Daily swing</dt><dd>±${
                SWINGS[profile.consistency]
              } Elo</dd></div><div><dt>Starting form</dt><dd>${
                signed(profile.form * FORM_ELO)
              } ${copy.draft.formChange}</dd></div>` +
              `</dl>${fitNotes(trait, profile, available)}
        <button class="secondary-button" data-action="pick" data-id="${esc(id)}" ${
                available ? '' : 'disabled'
              }>Enter ${esc(p.name)} ↗</button></article>`
            );
          })
          .join('')
      }</div>
    <p class="planning-note">${copy.strategy.basis}</p><p class="planning-note">${
        classic
          ? copy.draft.reference
          : copy.draft.expert
      }</p>` +
      `<button class="primary-button" data-action="close">Back to the offer →</button>`,
    'planning',
  );
}
function candidateCard(id) {
  const p = playerById(id),
    available = canDraft(p, ui.state.squad),
    alreadyPicked = ui.state.squad
      .filter(Boolean)
      .some((id) => playerById(id).personId === p.personId);
  const reason = alreadyPicked ? 'Already in your squad' : '';
  return (
    `<article class="candidate ${!available ? 'entered-candidate' : ''}"><span class="candidate-initial" aria-hidden="true">${p.rank}.<span>${
      p.flag
    }</span></span><span class="candidate-info"><span class="candidate-title">#${
      p.rank
    } IN ${playerOrigin(p)} ${p.year} <span>${
      esc(p.title || 'PLAYER')
    }</span></span><strong>${playerName(p, true)}</strong><span class="candidate-rating">${
      rating(p)
    } <small>GAME ELO</small></span><span class="source-rating">${
      revealed()
        ? `${eraLine(p)} · ${p.estimated ? 'estimate' : 'FIDE'} · ${p.year}`
        : 'Source rating hidden'
    }${
      reason
        ? ` · ${reason}`
        : ''
    }</span>${traitBadge(p, ui.state.offer.traits[id])}<span class="trait-description">${
      esc(traitById(ui.state.offer.traits[id])?.description || 'No match modifier.')
    }</span>${profileMarkup(ui.state.offer.profiles[id])}${fitNotes(ui.state.offer.traits[id], ui.state.offer.profiles[id], available)}<button class="entry-action" data-action="pick" data-id="${esc(p.id)}" ${ui.busy || !available ? 'disabled' : ''}>${
      available
        ? `Enter ${esc(p.name.split(' ').at(-1))} ↗`
        : 'Already entered'
    }</button></span><span class="candidate-end" aria-hidden="true"><span class="pick-arrow">↗</span></span>` +
    `</article>`
  );
}
function draftConsole() {
  const offer = ui.state.offer,
    nation = offer ? nationById(offer.nation) : null,
    complete = count() === 5;
  return (
    `<section class="draft-console ${
      offer ? 'has-offer' : ''
    }"><div class="console-top"><span class="section-number">01 / THE DRAFT</span>` +
    `<span class="draft-pick">PICK <strong>${
      Math.min(5, count() + 1)
    }</strong> OF 5</span></div><h2>${
      complete ? copy.draft.completeHeading : copy.draft.pickHeading
    }</h2><p class="console-description">${
      complete
        ? copy.draft.ready
        : copy.draft.offers
    }</p><div class="mode-switch" role="group" aria-label="Draft difficulty">` +
    `<button data-action="mode" data-mode="classic" class="${
      ui.state.mode === 'classic' ? 'active' : ''
    }" ${
      count() || offer ? 'disabled' : ''
    }>Classic <span>Ratings visible</span></button><button data-action="mode" data-mode="expert" class="${
      ui.state.mode === 'expert' ? 'active' : ''
    }" ${
      count() || offer ? 'disabled' : ''
    }>Expert <span>Ratings hidden</span></button></div>${
      complete
        ? `<div class="complete-draft"><span>♖</span>` +
          `<div class="complete-stats"><span>${
            revealed() ? average(ui.state.squad.slice(0, 4)) : '????'
          }<small>STARTING ELO</small></span><span>5<small>UNIQUE PLAYERS</small></span></div></div>` +
          `<button class="primary-button" data-action="start" ${
            ui.busy ? 'disabled' : ''
          }>Enter the Olympiad <span>→</span></button>` +
          `<p class="under-button">${copy.draft.swap}</p>`
        : `<div class="nation-draw ${offer ? 'drawn' : ''} ${
          ui.busy ? 'spinning' : ''
        }" aria-live="polite"><div class="nation-flag">${
          nation ? nation.flag : '✧'
        }</div><div><span>${
          nation
            ? nation.kind === 'legends'
              ? 'YOUR LEGENDS COLLECTION'
              : 'YOUR FEDERATION DRAW'
            : copy.draft.pool
        }</span><strong>${
          nation
            ? `${esc(nation.name)} <b class="snapshot-year">${offerPeriod(nation)}</b>`
            : copy.draft.drawPrompt
        }</strong><small>${
          nation
            ? `${
              nation.kind === 'legends'
                ? copy.draft.legends
                : `${nation.code} / TOP FIVE · ${nation.source.date}`
            }`
            : `${CATALOGUE.countrySnapshotCount.toLocaleString()} country-year rolls + ${
              CATALOGUE.legendCount
            } Legends collections`
        }</small></div>${
          nation
            ? '<span class="nation-code">' + nation.code + '</span>'
            : '<span class="globe-grid" aria-hidden="true">◎</span>'
        }</div>${
          offer
            ? `<button class="text-button compare-offer" data-action="draft-compare">Compare candidates ↗</button>` +
              `<div class="candidate-list">${
                offer.players.map(candidateCard).join('')
              }</div><button class="snapshot-source text-button" data-action="snapshot-source">Rating list &amp; ` +
              `source ↗</button><button class="reroll-button" data-action="reroll" ${
                !ui.state.rerolls || ui.busy ? 'disabled' : ''
              }>${icons.spin} &nbsp; ${copy.draft.redraw} <span>${
                ui.state.rerolls
              } left</span></button><p class="under-button">${copy.draft.permanent}</p>`
            : `<button class="primary-button" data-action="spin" ${ui.busy ? 'disabled' : ''}>${
              icons.spin
            } ${
              ui.busy
                ? ui.quickSimRunning
                  ? 'Simulating the Olympiad…'
                  : copy.draft.drawing
                : copy.draft.draw
            } <span>→</span></button><p class="under-button">${
              ui.state.rerolls
            } ${copy.draft.rerolls}</p>`
        }`
    }</section>`
  );
}
export function renderDraft() {
  return (
    `${hero()}${rankedStamp()}${replayControls()}<div class="content-wrap"><div class="game-toolbar"><div>` +
    `<button class="small-tag" data-action="archive">COUNTRIES &amp; YEARS ↗</button>` +
    `<button class="small-tag" data-action="explorer">PLAYERS &amp; EDITIONS ↗</button>` +
    `<button class="small-tag" data-action="field">ALL-TIME FIELD ↗</button>` +
    `<button class="small-tag" data-action="traits">PLAYER TRAITS ↗</button></div>` +
    `<div class="draft-shortcuts"><div class="draft-shortcut-buttons">` +
    `<button class="text-button" data-action="quick" ${
      ui.busy ? 'disabled' : ''
    }>Complete my team <span>↗</span></button>` +
    `<button class="quick-sim-button" data-action="quick-sim" aria-describedby="quick-sim-help" ${
      ui.busy ? 'disabled' : ''
    }>${
      ui.quickSimRunning ? 'Simulating…' : 'Quick sim'
    } <span aria-hidden="true">»</span></button></div><small id="quick-sim-help" aria-live="polite">${
      ui.quickSimRunning
        ? 'Playing 11 rounds with automatic rotation…'
        : count() === 5
          ? copy.draft.quickComplete
          : count()
            ? copy.draft.quickPartial
            : copy.draft.quickEmpty
    }</small></div></div><div class="draft-layout">${draftConsole()}${squadPanel()}</div>${
      eraNotice()
    }<div class="reset-row"><span><span class="mint-dot">` +
    `</span> ${copy.draft.saved}</span>` +
    `<button class="text-button" data-action="reset">${copy.draft.newDraft} ${
      icons.spin
    }</button></div></div>`
  );
}
