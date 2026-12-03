// Draft cards, squad registration and offer comparisons.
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
  modal,
  eraLine,
  signed,
  revealed,
  eraNotice,
} from './app-ui.js';
import { traitById } from './traits.js';
import { SWINGS, FORM_ELO } from './player-profile.js';
function hero() {
  const nation = ui.state.offer ? nationById(ui.state.offer.nation) : null;
  return `<section class="hero"><div class="edition-line"><span>TEAM SELECTION / PICK ${
    Math.min(5, count() + 1)
  } OF 5</span><span>THE FANTASY CHESS OLYMPIAD</span></div><div class="hero-copy"><h1>${
    count() === 5
      ? 'Team registration'
      : nation
        ? `${esc(nation.name)}, ${esc(offerPeriod(nation))}`
        : 'Open your scorebook.'
  }</h1><p>${
    count() === 5
      ? 'Five names entered. Check the boards.'
      : 'One name for the team sheet. Choose carefully.'
  }</p></div></section>`;
}
function squadSlot(id, i) {
  const p = playerById(id);
  return `<button class="squad-slot ${p ? 'filled' : ''} ${
    ui.selectedSlot === i && ui.state.phase === 'draft' ? 'selected' : ''
  } ${ui.swapSlot === i ? 'swap-selected' : ''} ${
    i === 4 ? 'reserve-slot' : ''
  }" data-action="slot" data-slot="${i}" aria-pressed="${
    ui.selectedSlot === i && ui.state.phase === 'draft'
  }" ${p ? 'title="Click to swap positions"' : ''}><span class="slot-label">${
    i === 4
      ? 'THE RESERVE'
      : `BOARD 0${i + 1}`
  } ${p ? '<span class="slot-status" aria-hidden="true">●</span>' : ''}</span>${
    p
      ? `<span class="piece-token" aria-hidden="true">${
        icons[pieces[i]]
      }</span><span class="slot-player">${esc(p.name)}</span><span class="slot-meta">${p.flag} ${
        playerOrigin(p)
      } ${p.year} <b>·</b> ${rating(p)}</span>${traitBadge(p, ui.state.traits[p.id])}${
        profileMarkup(ui.state.profiles[p.id], ui.state.profiles[p.id].form, true)
      }`
      : `<span class="empty-piece" aria-hidden="true">${
        icons[pieces[i]]
      }</span><span class="slot-empty">${
        i === 4 ? 'reserve' : 'name'
      }</span><span class="slot-plus" aria-hidden="true">+</span>`
  }</button>`;
}
function squadPanel() {
  const complete = count() === 5;
  return (
    `<section class="squad-panel"><div class="panel-title"><div>` +
    `<span class="section-number">02 / TEAM REGISTRATION</span><h2>Team registration</h2></div>` +
    `<button class="text-button on-dark" data-action="team-name" aria-label="${
      esc(ui.state.teamName)
    } — rename team">${
      count() || ui.state.teamName !== initialState().teamName
        ? esc(ui.state.teamName)
        : 'Name your team'
    } <span aria-hidden="true">✎</span></button></div><div class="board-surface">` +
    `<div class="board-coordinate coordinate-top">a <span>b</span> c <span>d</span> e <span>f</span> g ` +
    `<span>h</span></div><div class="squad-grid">${
      ui.state.squad.slice(0, 4).map(squadSlot).join('')
    }</div><div class="reserve-row"><span class="reserve-note">FOUR MINDS.<br>ONE MISSION.</span>${
      squadSlot(ui.state.squad[4], 4)
    }<span class="reserve-note reserve-right">THE ROAD<br>TO 11–0–0.</span></div>` +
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
    }<small> ELO</small></strong></div></div><div class="squad-profiles">` +
    `<span>You choose the lineup.</span><button class="text-button on-dark" data-action="profiles" ${
      count() ? '' : 'disabled'
    }>Team profiles ↗</button></div><div class="squad-panel-bottom"><span><span class="mint-dot"></span> ${
      complete
        ? 'Squad complete. Ready for the world.'
        : 'Select a board, then draft a player to fill it.'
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
    `<span class="section-number">YOUR CURRENT OFFER</span><h2 id="dialog-title">Compare the five.</h2>` +
      `<p class="dialog-lead">Balance immediate strength, specialist conditions and endurance. These are ` +
      `the assignments already rolled for this offer.</p>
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
              } ${p.year}${available ? '' : ' · ALREADY DRAFTED'}</span><h3>${esc(p.name)}</h3>
        ${
                classic
                  ? `<p><strong>${p.rating}</strong> game Elo · ${
                    eraLine(p)
                  }</p><p class="comparison-outlook"><strong>${
                    (value * 100).toFixed(1)
                  }%</strong> reference board score${
                    available && Math.abs(value - best) < 1e-12 ? ' · Highest available outlook' : ''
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
              } Elo, evolves during play</dd></div>` +
              `</dl>
        <button class="secondary-button" data-action="pick" data-id="${esc(id)}" ${
                available ? '' : 'disabled'
              }>Enter ${esc(p.name)} ↗</button></article>`
            );
          })
          .join('')
      }</div>
    <p class="planning-note">${
        classic
          ? 'The reference outlook is the same estimate used by Quick Draft: average board score across nine ' +
            'appearances in eleven rounds against a neutral 2720 reference, integrating trait/style effects, ' +
            'fatigue, decaying starting form and daily swings. It is a comparison aid, not a forecast of your ' +
            'tournament.'
          : 'Expert keeps source ratings, game ratings and estimates derived from ratings hidden here. Compare visible traits, styles and profiles.'
      } Source observations and all five offered players stay unchanged.</p>` +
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
    `<button class="candidate" data-action="pick" data-id="${p.id}" ${
      ui.busy || !available ? 'disabled' : ''
    }><span class="candidate-initial" aria-hidden="true">${p.rank}.<span>${
      p.flag
    }</span></span><span class="candidate-info"><span class="candidate-title">#${
      p.rank
    } IN ${playerOrigin(p)} ${p.year} <span>${
      esc(p.title || 'PLAYER')
    }</span></span><strong>${esc(p.name)}</strong><span class="candidate-rating">${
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
    }</span>${profileMarkup(ui.state.offer.profiles[id])}<span class="entry-action">${
      available
        ? `Enter ${esc(p.name.split(' ').at(-1))} ↗`
        : 'Already entered'
    }</span></span><span class="candidate-end" aria-hidden="true"><span class="pick-arrow">↗</span></span>` +
    `</button>`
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
      complete ? 'The sheet is complete.' : 'Choose one for the team.'
    }</h2><p class="console-description">${
      complete
        ? 'Your five are ready. Set your boards before round one.'
        : 'Published top fives and pre-1927 Legends. Every offer keeps all five names.'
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
        ? `<div class="complete-draft"><span>♖</span><strong>The world is waiting.</strong>` +
          `<p>Four boards, eleven rounds.<br>How far can your team go?</p><div class="complete-stats"><span>${
            revealed() ? average(ui.state.squad.slice(0, 4)) : '????'
          }<small>STARTING ELO</small></span><span>5<small>UNIQUE PLAYERS</small></span></div></div>` +
          `<button class="primary-button" data-action="start" ${
            ui.busy ? 'disabled' : ''
          }>Enter the Olympiad <span>→</span></button>` +
          `<p class="under-button">Click two players on your team to swap their positions.</p>`
        : `<div class="nation-draw ${offer ? 'drawn' : ''} ${
          ui.busy ? 'spinning' : ''
        }" aria-live="polite"><div class="nation-flag">${
          nation ? nation.flag : '✧'
        }</div><div><span>${
          nation
            ? nation.kind === 'legends'
              ? 'YOUR LEGENDS COLLECTION'
              : 'YOUR FEDERATION DRAW'
            : 'THE WORLD IS YOUR PLAYER POOL'
        }</span><strong>${
          nation
            ? `${esc(nation.name)} <b class="snapshot-year">${offerPeriod(nation)}</b>`
            : 'Which country and year?'
        }</strong><small>${
          nation
            ? `${
              nation.kind === 'legends'
                ? 'MIXED ERAS · FIVE HISTORICAL GREATS'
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
              }>${icons.spin} &nbsp; Redraw nation <span>${
                ui.state.rerolls
              } left</span></button><p class="under-button">Choose wisely. This pick is permanent.</p>`
            : `<button class="primary-button" data-action="spin" ${ui.busy ? 'disabled' : ''}>${
              icons.spin
            } ${
              ui.busy
                ? ui.quickSimRunning
                  ? 'Simulating the Olympiad…'
                  : 'Drawing your nation…'
                : 'Spin a nation'
            } <span>→</span></button><p class="under-button">${
              ui.state.rerolls
            } nation rerolls available. Make them count.</p>`
        }`
    }</section>`
  );
}
function bottomCards() {
  return (
    `<section class="insight-row"><div class="insight"><span class="insight-icon">♙</span><div>` +
    `<strong>Build beyond borders</strong><p>Your dream team, drawn from across the world.</p></div></div>` +
    `<div class="insight"><span class="insight-icon">⚑</span><div><strong>The real team format</strong>` +
    `<p>Four active boards. One game-changing reserve.</p></div></div><div class="insight">` +
    `<span class="insight-icon">✦</span><div><strong>Chase the impossible</strong>` +
    `<p>Eleven wins. No draws. No losses. Can you?</p></div></div></section>`
  );
}
export function renderDraft() {
  return (
    `${hero()}<div class="content-wrap"><div class="game-toolbar"><div>` +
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
          ? 'Your squad. Auto-rotate all 11 rounds.'
          : count()
            ? 'Keep your picks. Auto-draft and simulate.'
            : 'Auto-draft a squad. Play all 11 rounds.'
    }</small></div></div><div class="draft-layout">${draftConsole()}${squadPanel()}</div>${
      eraNotice()
    }${bottomCards()}<div class="reset-row"><span><span class="mint-dot">` +
    `</span> Your progress saves automatically in this browser.</span>` +
    `<button class="text-button" data-action="reset">Start fresh ${
      icons.spin
    }</button></div></div>`
  );
}
