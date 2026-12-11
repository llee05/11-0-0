// Person search and sampled-edition reference views.
import { playerName } from './player-biography.js';
import { copy } from './content.js';
import { ui } from './app-state.js';
import { $, modal } from './app-ui.js';
import { esc, playerOrigin, signed, catalogueTrait } from './app-markup.js';
import { PLAYERS, NATIONS, nationById } from './engine.js';
import { ERA_DISCLAIMER } from './rating-rules.js';
import { indexPeople, searchPeople } from './player-explorer.js';
let peopleIndex = null;
function people() {
  return (peopleIndex ??= indexPeople(PLAYERS, NATIONS));
}
export function playerExplorer() {
  const federations = [
    ...new Map(NATIONS.filter((n) => n.kind === 'country').map((n) => [n.code, n.name])).entries(),
  ].sort((a, b) => a[1].localeCompare(b[1]));
  modal(
    `<h2 id="dialog-title">${copy.catalogue.players}</h2>` +
      `<p class="dialog-lead">${copy.catalogue.playerHelp}</p>
    <div class="explorer-filters"><div>` +
      `<label class="input-label" for="player-search">PLAYER, COUNTRY OR YEAR</label>` +
      `<input type="search" id="player-search" value="${
        esc(ui.explorerFilters.query)
      }" placeholder="${copy.catalogue.searchExample}" autocomplete="off"></div>
    <div>` +
      `<label class="input-label" for="player-country">FEDERATION</label><select id="player-country">` +
      `<option value="">All federations</option>${
        federations
          .map(
            ([code, name]) =>
              `<option value="${esc(code)}" ${ui.explorerFilters.country === code ? 'selected' : ''}>${
                esc(name)
              } (${esc(code)})</option>`,
          )
          .join('')
      }</select></div>
    <div><label class="input-label" for="player-era">SOURCE ERA</label>` +
      `<select id="player-era">${
        [
          ['', 'All source eras'],
          ['legends', 'Legends · before 1927'],
          ['historical', 'Country estimates · 1927–1970'],
          ['fide', 'FIDE · 1972–2026'],
        ]
          .map(
            ([value, name]) =>
              `<option value="${value}" ${ui.explorerFilters.era === value ? 'selected' : ''}>${
                name
              }</option>`,
          )
          .join('')
      }</select></div></div>
    <p id="explorer-count" role="status" aria-live="polite"></p>` +
      `<div id="explorer-results" class="explorer-results"></div>` +
      `<button class="primary-button" data-action="close">Back to the game →</button>`,
    'planning',
  );
  renderPeople();
  $('#player-search').focus({
    preventScroll: true,
  });
}
export function renderPeople() {
  const matches = searchPeople(people(), ui.explorerFilters);
  $('#explorer-count').textContent =
    `${matches.length} ${matches.length === 1 ? 'person' : 'people'} · showing ${
      Math.min(ui.explorerLimit, matches.length)
    }`;
  $('#explorer-results').innerHTML = matches.length
    ? `${
      matches
        .slice(0, ui.explorerLimit)
        .map(
          (p) =>
            `<div class="explorer-person"><strong>${
              playerName(p.editions[0], true)
            }</strong><span>${Math.min(...p.editions.map((e) => e.year))}–${
              Math.max(...p.editions.map((e) => e.year))
            } · ${p.editions.length} sampled ${
              p.editions.length === 1 ? 'edition' : 'editions'
            } · ${
              [...new Set(p.editions.map((e) => playerOrigin(e)))].map(esc).join(', ')
            }</span><button class="text-button" data-action="player-history" data-id="${esc(p.id)}">${copy.biography.editions} ↗<span class="sr-only">: ${esc(p.name)}</span></button></div>`,
        )
        .join('')
    }${
      matches.length > ui.explorerLimit
        ? '<button class="secondary-button" data-action="explorer-more">Show 60 more players</button>'
        : ''
    }`
    : '<p class="explorer-empty">No sampled editions match. Try a different name, federation or source era.</p>';
}
export function playerHistory(personId) {
  const person = people().find((p) => p.id === personId);
  if (!person) return;
  const editions = [...person.editions].sort(
    (a, b) => a.source.date.localeCompare(b.source.date) || a.id.localeCompare(b.id),
  );
  const best = [...editions].sort(
    (a, b) => b.rating - a.rating || b.year - a.year || a.id.localeCompare(b.id),
  )[0];
  modal(
    `<button class="text-button" data-action="explorer">← Player explorer</button>` +
      `<span class="section-number">${
        editions.length
      } SAMPLED EDITIONS</span><h2 id="dialog-title">${
        esc(person.name)
      }</h2><p>${playerName(best, true)}</p><p class="dialog-lead">${
        person.names.length > 1
          ? `Source name variants: ${person.names.map(esc).join(' · ')}. `
          : ''
      }Best sampled game edition: ${esc(playerOrigin(best))} ${best.year} · ${
        best.rating
      } game Elo (${best.rawRating} source, ${signed(best.eraAdjustment)} era).</p>
    ${
        catalogueTrait(best)
      }<div class="report-table-wrap" tabindex="0" role="region" aria-label="Sampled player editions">` +
      `<table class="edition-table"><caption>Source ratings and game editions</caption><thead><tr>` +
      `<th scope="col">Source date</th><th scope="col">Period federation</th><th scope="col">Source</th>` +
      `<th scope="col">Era adjustment</th><th scope="col">Game</th><th scope="col">Evidence</th></tr>` +
      `</thead><tbody>${
        editions
          .map(
            (p) =>
              `<tr><th scope="row">${esc(p.source.date)}<br>${playerName(p)}</th><td>${
                p.offerKind === 'legends'
                  ? 'Legends · no affiliation inferred'
                  : `${esc(nationById(p.nation).name)} (${esc(p.federation)})`
              }</td><td>${p.rawRating}<small>${
                p.estimated ? 'estimate' : 'FIDE'
              }</small></td><td>${signed(p.eraAdjustment)}</td><td><strong>${
                p.rating
              }</strong></td><td><a href="${
                esc(p.source.url)
              }" target="_blank" rel="noopener">Source ↗</a>` +
              `<button class="text-button" data-action="archive-country" data-id="${
                esc(p.nation)
              }">Full top five ↗</button></td></tr>`,
          )
          .join('')
      }</tbody></table></div>
    <p class="planning-note">These are selected source observations, not an ` +
      `exhaustive career history or a claim about a player's career peak. Federation follows each period's ` +
      `audited source; historical affiliations retain their temporal qualifications in the source notes. ` +
      `Legends infer no national affiliation. ${
        esc(ERA_DISCLAIMER)
      } Fixed profiles are game presets; unprofiled players roll only when offered in a draft.</p>` +
      `<button class="primary-button" data-action="explorer">Explore more players →</button>`,
    'planning',
  );
}
