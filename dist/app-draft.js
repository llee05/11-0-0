import {rankedStamp} from './app-leaderboard.js';
import {replayControls} from './app-replay.js';
import { playerName } from './player-biography.js';
// Draft cards, squad registration and offer comparisons.
import { copy } from './content.js';
import { ui } from './app-state.js';
import {
  nationById,
  playerById,
  average,
  canDraft,
  draftEstimates,
  conditionMix,
} from './engine.js';
import { modal } from './app-ui.js';
import {
  count,
  esc,
  offerPeriod,
  icons,
  playerOrigin,
  rating,
  traitBadge,
  profileMarkup,
  eraLine,
  signed,
  revealed,
  eraNotice,
} from './app-markup.js';
import { traitById, TRAIT_CONDITIONS } from './traits.js';
import { SWINGS } from './player-profile.js';
import { candidateFit, squadFit } from './squad-strategy.js';

// Expert links open the catalogue record by ID without embedding its ratings in the offer.
function draftPlayerName(player, portrait = false) {
  const {id, personId, name} = player;
  return playerName(ui.state.mode === 'classic' ? player : {id, personId, name}, portrait);
}

function fitNotes(trait, profile, available = true, squad = ui.state.squad) {
  const notes = copy.strategy, fit = candidateFit(trait, profile, squad, ui.state.traits, ui.state.profiles);
  const conditions = ids => ids.map(id => notes.conditions[id]).join(', ');
  const targets = ids => ids.map(id => notes.targets[id]).join(', ');
  const steers = TRAIT_CONDITIONS[trait];
  return `<span class="draft-fit">${[
    fit.conditions.length ? notes.preferred(conditions(fit.conditions)) : notes.steady,
    steers ? notes.steers(steers.map(kind => notes.kinds[kind]).join(', ')) : '',
    ...(available && squad.some(Boolean) ? [fit.adds.length ? notes.adds(conditions(fit.adds)) : fit.conditions.length ? notes.shares : ''] : []),
    fit.counters.length ? notes.counters(targets(fit.counters)) : '',
    available && squad.some(Boolean) && fit.addsCounters.length ? notes.addsCounters(targets(fit.addsCounters)) : '',
    fit.cautions.length ? notes.cautions(targets(fit.cautions)) : '',
  ].filter(Boolean).map(text => `<span>${esc(text)}</span>`).join('')}</span>`;
}

// Classic only: the shared Quick Draft estimate, split into the player's own
// value and what the player adds to the current squad. Expert shows none.
function estimateNotes(id, estimates) {
  if (ui.state.mode !== 'classic' || !ui.state.offer) return '';
  const notes = copy.strategy, state = ui.state;
  const own = estimates.find(e => e.id === id);
  if (!own) return '';
  const points = value => signed(Number((value * 100).toFixed(1)));
  const p = playerById(id), top = estimates.reduce((a, b) => playerById(b.id).rating > playerById(a.id).rating ? b : a);
  const board = state.squad.filter(other => other && playerById(other).rating >= p.rating).length + 1;
  return `<span class="draft-estimate">${[
    board > 4 ? notes.likelyReserve : notes.likelyBoard(board),
    state.squad.some(Boolean) ? notes.squadFit(points(own.composition)) : notes.ownFit(points(own.composition)),
    own.id === estimates[0].id ? notes.bestFit : '',
    playerById(top.id).rating > p.rating ? notes.tradeoff(playerById(top.id).name, playerById(top.id).rating - p.rating, points(own.value - top.value)) : '',
  ].filter(Boolean).map(text => `<span>${esc(text)}</span>`).join('')}</span>`;
}

function conditionOutlook() {
  const notes = copy.strategy, state = ui.state;
  const traits = state.squad.filter(Boolean).map(id => state.traits[id]);
  const mix = conditionMix(traits);
  return `<p class="condition-mix"><strong>${notes.mixTitle}</strong> ${esc(Object.keys(notes.kinds).map(kind => {
    const share = mix.reduce((sum, value, i) => sum + (['theory', 'sharp', 'quiet', 'technical', 'technical'][i] === kind ? value : 0), 0);
    return notes.mixShare(notes.kinds[kind], Math.round(share * 100));
  }).join(' · '))}</p><p>${notes.mixHelp}</p>`;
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
  return `<details class="squad-options"><summary>${notes.title}</summary><p>${notes.help}</p>${conditionOutlook()}${
    fit.length ? `<dl>${rows || `<div><dd>${notes.noSpecialty}</dd></div>`}</dl>` : `<p>${notes.empty}</p>`
  }${counters ? `<h4>${notes.matchup}</h4><dl>${counters}</dl>` : ''}${reserve ? `<h4>${notes.reserve}</h4><p>${notes.reserveHelp}</p>${
    fitNotes(state.traits[reserve], state.profiles[reserve], true, state.squad.slice(0, 4))
  }<p>${notes.workload(14 - state.profiles[reserve].stamina)}</p>` : ''}</details>`;
}
function hero() {
  const nation = ui.state.offer ? nationById(ui.state.offer.nation) : null;
  const filled = count();
  const progress = [
    (filled || nation) && copy.draft.modes[ui.state.mode],
    filled < 5 && copy.draft.progress(filled + 1),
  ].filter(Boolean).join(' · ');
  const heading = nation
    ? `<span aria-hidden="true">${esc(nation.flag)}</span> ${esc(nation.name)}, ${esc(offerPeriod(nation))}`
    : filled === 5 ? copy.draft.completeHeading : copy.draft.heading;
  return `<div class="hero"><h1 tabindex="-1">${heading}</h1>
    <span class="draft-pick">${progress}</span></div>`;
}

function squadSlot(id, i) {
  const p = playerById(id);
  const selected = p ? ui.swapSlot === i : ui.selectedSlot === i;
  const label = i === 4 ? copy.draft.reserve : copy.draft.board(i + 1);
  const classes = ['squad-slot', i === 4 && 'reserve-slot', p && 'filled',
    selected && (p ? 'swap-selected' : 'selected')];
  return `<div class="${classes.filter(Boolean).join(' ')}">
    <button class="slot-label slot-control" data-action="slot" data-slot="${i}" aria-pressed="${selected}">${label}${
      p ? `<span class="sr-only"> · ${esc(p.name)}</span>` : `<span class="slot-empty" aria-hidden="true">${copy.draft.empty}</span>`
    }</button>${p ? `
      <span class="slot-player">${draftPlayerName(p)}</span>
      <span class="slot-meta">${esc(p.flag)} ${esc(playerOrigin(p))} ${p.year} · ${rating(p)}</span>
      ${traitBadge(p, ui.state.traits[id])}
      ${profileMarkup(ui.state.profiles[id], ui.state.profiles[id].form, true)}` : ''}
  </div>`;
}

function squadPanel() {
  const filled = count();
  const starters = ui.state.squad.slice(0, 4);
  return `<section class="squad-panel">
    <div class="panel-title"><h2>${copy.draft.registration}</h2><span>${filled} / 5</span></div>
    <div class="board-surface">
      <div class="squad-grid">${starters.map(squadSlot).join('')}</div>
      <div class="reserve-row">${squadSlot(ui.state.squad[4], 4)}</div>
    </div>
    ${starters.some(Boolean) && revealed() ? `<div class="squad-summary">${copy.draft.teamRating} <strong>${average(starters)}</strong></div>` : ''}
    ${filled ? `<div class="squad-profiles">
      <button class="text-button" data-action="profiles">${copy.draft.profiles} ↗</button>
      ${filled > 1 && (revealed() || filled === 5) ? `<button class="text-button" data-action="sort">${copy.draft.sort} ${icons.spin}</button>` : ''}
    </div>` : ''}
    ${squadOptions()}
  </section>`;
}

export function compareDraft() {
  if (ui.state.phase !== 'draft' || !ui.state.offer) return;
  const offer = ui.state.offer, c = copy.draft,
    classic = ui.state.mode === 'classic';
  const estimates = classic ? draftEstimates(offer, ui.state.squad, ui.state.traits, ui.state.profiles) : [];
  // Each card has the same seven rows so that the grid can align them across
  // candidates: heading, rating, estimate, trait, profile, notes and action.
  const card = (id) => {
    const p = playerById(id), profile = offer.profiles[id], trait = offer.traits[id],
      available = canDraft(p, ui.state.squad), estimate = estimates.find(e => e.id === id),
      best = estimate && estimate.id === estimates[0].id;
    return `<article class="comparison-card${best ? ' best-estimate' : ''}${available ? '' : ' entered-candidate'}">
      <header><span class="section-number">${classic ? `#${p.rank} · ` : ''}${esc(playerOrigin(p))} ${p.year}${
        available ? '' : ` · ${c.alreadyDrafted}`}</span><h3>${draftPlayerName(p, true)}</h3></header>
      <p class="comparison-rating">${classic ? `<strong>${p.rating}</strong> ${c.gameRating} · ${eraLine(p)}` : c.expertHidden}</p>
      <div class="comparison-estimate">${estimate ? `<p class="comparison-outlook"><strong>${
        (estimate.value * 100).toFixed(1)}%</strong> ${c.squadEstimate}${best ? ` · ${c.bestEstimate}` : ''}<small>${
        c.estimateParts((estimate.individual * 100).toFixed(1), signed(Number((estimate.composition * 100).toFixed(1))))}</small></p>` : ''}</div>
      <div class="comparison-trait">${traitBadge(p, trait)}<p>${esc(traitById(trait)?.description || c.noModifier)}</p></div>
      <div class="comparison-profile">${profileMarkup(profile, profile.form, true)}<dl>
        <div><dt>${c.staminaLevel(profile.stamina)}</dt><dd>${c.workload(14 - profile.stamina)}</dd></div>
        <div><dt>${c.consistencyLevel(profile.consistency)}</dt><dd>${c.swing(SWINGS[profile.consistency])}</dd></div></dl></div>
      <details class="comparison-notes"><summary>${c.matchups}<span class="sr-only"> · ${esc(p.name)}</span></summary>
        ${fitNotes(trait, profile, available)}${available ? estimateNotes(id, estimates) : ''}</details>
      <button class="secondary-button" data-action="pick" data-id="${esc(id)}" ${available ? '' : 'disabled'}>${
        available ? c.enter : c.entered}<span class="comparison-name"> ${esc(p.name)}</span></button></article>`;
  };
  modal(
    `<h2 id="dialog-title">${c.compare}</h2>
    <div class="comparison-grid">${offer.players.map(card).join('')}</div>
    <p class="planning-note">${copy.strategy.basis}</p><p class="planning-note">${classic ? c.reference : c.expert}</p>` +
      `<button class="primary-button" data-action="close">${c.backToOffer}</button>`,
    'compare',
  );
}
// Classic shows the shared squad estimate beside the rating so that the
// trade-off between rating and squad fit reads without opening the notes.
function candidateEstimate(id, estimates) {
  const estimate = estimates.find(e => e.id === id);
  if (!estimate) return '';
  const best = estimate.id === estimates[0].id;
  return `<span class="candidate-estimate${best ? ' best' : ''}"><b>${(estimate.value * 100).toFixed(1)}%</b> ${
    copy.draft.squadEstimate}${best ? ` · ${copy.draft.bestMark}` : ''}</span>`;
}

function candidateCard(id, estimates = []) {
  const p = playerById(id), offer = ui.state.offer;
  const available = canDraft(p, ui.state.squad);
  const trait = offer.traits[id], profile = offer.profiles[id];
  const c = copy.draft;
  return `<article class="candidate ${available ? '' : 'entered-candidate'}">
    <div class="candidate-info">
      <span class="candidate-title">${revealed() ? `#${p.rank} · ` : ''}${esc(p.title || c.player)}${p.offerKind === 'legends' ? ` · ${p.year}` : ''}</span>
      <strong>${draftPlayerName(p, true)}</strong>
    </div>
    <div class="candidate-rating">${rating(p)} <small>${c.gameRating}</small>
      <span class="source-rating">${revealed() ? `${eraLine(p)} · ${p.estimated ? c.estimate : c.official}` : c.hidden}</span>
      ${available ? candidateEstimate(id, estimates) : ''}
    </div>
    <div class="candidate-profile">
      ${traitBadge(p, trait)}${profileMarkup(profile)}
      <details class="candidate-notes"><summary>${c.matchups}<span class="sr-only"> · ${esc(p.name)}</span></summary>
        <span class="trait-description">${esc(traitById(trait)?.description || c.noModifier)}</span>
        ${fitNotes(trait, profile, available)}${available ? estimateNotes(id, estimates) : ''}
      </details>
    </div>
    <button class="entry-action" data-action="pick" data-id="${esc(p.id)}" ${ui.busy || !available ? 'disabled' : ''}>
      ${available ? c.enter : c.entered}<span class="sr-only"> ${esc(p.name)}</span>
    </button>
  </article>`;
}

function draftConsole() {
  const offer = ui.state.offer, c = copy.draft;
  const disabled = ui.busy ? 'disabled' : '';
  if (offer) {
    const nation = nationById(offer.nation),
      estimates = ui.state.mode === 'classic' ? draftEstimates(offer, ui.state.squad, ui.state.traits, ui.state.profiles) : [];
    return `<section class="draft-console has-offer">
      <div class="offer-tools">
        <button class="text-button" data-action="draft-compare">${c.compare} ↗</button>
        <button class="text-button" data-action="snapshot-source"><span class="nation-code">${esc(nation.code)}</span> ${nation.kind === 'legends' ? c.legends : c.list} ↗</button>
      </div>
      <div class="candidate-list">${offer.players.map(id => candidateCard(id, estimates)).join('')}</div>
      <div class="offer-tools"><button class="reroll-button" data-action="reroll" ${!ui.state.rerolls || ui.busy ? 'disabled' : ''}>
        ${icons.spin} ${c.redraw} <span>${c.left(ui.state.rerolls)}</span>
      </button><small>${c.permanent}</small></div>
    </section>`;
  }
  if (count() === 5) {
    return `<section class="draft-console"><p class="console-description">${c.ready} ${c.swap}</p>
      <button class="primary-button" data-action="start" ${disabled}>${c.start} <span>→</span></button></section>`;
  }
  return `<section class="draft-console">
    <p class="console-description">${c.roster} ${c.offers}</p>
    ${count() ? '' : `<div class="mode-switch" role="group" aria-label="${c.modeLabel}">
      ${Object.entries(c.modes).map(([mode, name]) => `<button data-action="mode" data-mode="${mode}"
        aria-pressed="${ui.state.mode === mode}" ${disabled}>${name} <span>${c.visibility[mode]}</span></button>`).join('')}
    </div>`}
    <button class="primary-button" data-action="spin" ${disabled}>${icons.spin} ${
      ui.busy ? ui.quickSimRunning ? c.simulating : c.drawing : c.draw
    } <span>→</span></button>
    <p class="under-button">${ui.state.rerolls} ${c.rerolls}</p>
  </section>`;
}

function shortcuts() {
  const c = copy.draft;
  return `<div class="draft-shortcuts">
    ${count() === 5 ? '' : `<button class="text-button" data-action="quick" ${ui.busy ? 'disabled' : ''}>${c.quick} ↗</button>`}
    <button class="text-button" data-action="quick-sim" aria-describedby="quick-sim-help" ${ui.busy ? 'disabled' : ''}>
      ${ui.quickSimRunning ? c.busy : c.quickSim} <span aria-hidden="true">»</span>
    </button>
    <small id="quick-sim-help" aria-live="polite">${ui.quickSimRunning ? c.autoRotation
      : count() === 5 ? c.quickComplete : count() ? c.quickPartial : c.quickEmpty}</small>
  </div>`;
}

export function renderDraft() {
  const c = copy.draft;
  return `${hero()}${rankedStamp()}${replayControls()}<div class="content-wrap">
    <div class="draft-layout">
      <div class="draft-main">${draftConsole()}${shortcuts()}</div>
      ${squadPanel()}
    </div>
    <div class="game-toolbar">
      <button class="text-button" data-action="archive">${c.archive} ↗</button>
      <button class="text-button" data-action="explorer">${c.explorer} ↗</button>
      <button class="text-button" data-action="field">${c.field} ↗</button>
      <button class="text-button" data-action="traits">${c.traits} ↗</button>
    </div>
    ${eraNotice()}
    <div class="reset-row"><span><span class="mint-dot"></span> ${c.saved}</span>
      <button class="text-button" data-action="reset">${c.newDraft} ${icons.spin}</button>
    </div>
  </div>`;
}
