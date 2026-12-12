// Catalogue loading, snapshot sources, archive and national field reference.
export {ratingGuide,traitsGuide,teamProfiles,rules} from './app-guides.js';
export {playerExplorer,renderPeople,playerHistory} from './app-player-explorer.js';
import {sourceNationById,opponentIndex} from './engine-catalogue.js';
import { playerName } from './player-biography.js';
import { copy } from './content.js';
import { ui } from './app-state.js';
import { $, modal } from './app-ui.js';
import {
  esc,
  playerOrigin,
  signed,
  catalogueTrait,
  offerPeriod,
  traitBadge,
  profileMarkup,
  fatigueMarkup,
  eraLine,
} from './app-markup.js';
import {
  configureCatalogue,
  NATIONS,
  nationById,
  CATALOGUE,
  playerById,
  OPPONENTS,
  previewTeams,
} from './engine.js';
import { ERA_DISCLAIMER } from './rating-rules.js';
// Reference history includes sourced editions below the draft eligibility cutoff.
export let recordEditions = [];
export async function loadCatalogue() {
  $('#main').innerHTML =
    `<div class="content-wrap catalogue-loading" role="status">${copy.catalogue.loading}</div>`;
  try {
    const response = await (window.__cataloguePromise ||
      fetch(document.querySelector('meta[name="catalogue-url"]')?.content || '/api/catalog'));
    if (!response.ok) throw new Error('Catalogue unavailable');
    const catalogue = await response.json();
    configureCatalogue(catalogue);
    recordEditions = [...catalogue.players, ...(catalogue.opponentPool?.players ?? [])];
  } catch (error) {
    $('#main').innerHTML =
      `<div class="content-wrap catalogue-loading"><h1>${copy.catalogue.unavailable}</h1>` +
      `<p>${copy.catalogue.savedProgress}</p><a class="primary-button" href="./">Try again</a>` +
      '</div>';
    throw error;
  }
}
export function archive() {
  const years = CATALOGUE.requestedYears || CATALOGUE.years;
  modal(
    `<h2 id="dialog-title">${copy.catalogue.archive}</h2><p class="dialog-lead">${
        CATALOGUE.countrySnapshotCount.toLocaleString()
      } country-year rolls across ${CATALOGUE.countryCount} federation codes, plus ${
        CATALOGUE.legendCount
      } pre-1927 Legends collections. Country rolls show source top fives; Legends mix the strongest ` +
      `observed early editions across countries and years.</p><h3>Before 1927 · Legends</h3>` +
      `<p>Mixed-country collections of five distinct historical players. Each player keeps their actual ` +
      `rating date and source.</p><div class="archive-grid legends-grid">${
        NATIONS.filter((n) => n.kind === 'legends')
          .map(
            (n) =>
              `<button data-action="archive-country" data-id="${n.id}">${n.flag} ${
                esc(n.name)
              } <span>Before 1927</span></button>`,
          )
          .join('')
      }</div><label class="input-label" for="archive-year">EXPLORE A SNAPSHOT YEAR</label>` +
      `<select id="archive-year">${
        years
          .map(
            (year) =>
              `<option value="${year}">${year}</option>`,
          )
          .join('')
      }</select><div id="archive-countries"></div><div class="rules-note">` +
      `<strong>Era-balanced game ratings.</strong><p>${
        esc(ERA_DISCLAIMER)
      } Only country-year snapshots with at least one player with a source rating of ${CATALOGUE.minimumTopRating} or higher are included; ` +
      `all five players remain available within those snapshots.</p>` +
      `<strong>${copy.catalogue.earlyCoverage}</strong><p>${
        CATALOGUE.missingYears.length
          ? `Years without a qualifying country top five: ${CATALOGUE.missingYears.join(', ')}.`
          : 'Every scheduled year is represented. Early country coverage is selective; only audited top fives meeting the rating cutoff are available.'
      } Pre-1971 ratings are historical estimates. Audited country data begins in 1927; the first country ` +
      `snapshot above the cutoff is ${
        Math.min(...CATALOGUE.years)
      }. January 1944 still awaits an affiliation audit. Legends add earlier individual editions without ` +
      `asserting historical national teams.</p></div>` +
      `<button class="primary-button" data-action="close">Back to the draft →</button>`,
  );
  renderArchiveYear(years[0]);
}
export function renderArchiveYear(year) {
  const nations = NATIONS.filter((n) => n.kind === 'country' && n.year === Number(year));
  $('#archive-countries').innerHTML =
    `<p class="archive-summary">${
      nations.length
        ? `${nations.length} country snapshots · list dated ${nations[0].source.date}`
        : (CATALOGUE.belowCutoffYears || []).includes(Number(year))
          ? `No country snapshot has a source rating of ${CATALOGUE.minimumTopRating} or higher for ${Number(year)}.`
          : `No audited country top five is available for ${Number(year)} yet.`
    }</p><div class="archive-grid">${
      nations
        .map(
          (n) =>
            `<button data-action="archive-country" data-id="${n.id}">${n.flag} ${esc(n.name)} <span>${
              n.year
            }</span></button>`,
        )
        .join('')
    }</div>`;
}
export function snapshotSource(id = ui.state.offer?.nation) {
  const nation = sourceNationById(id);
  if (!nation) return;
  modal(
    `<span class="section-number">${esc(nation.code)} / ${
      esc(offerPeriod(nation))
    }</span><h2 id="dialog-title">${nation.flag} ${esc(nation.name)} ${
      esc(offerPeriod(nation))
    }</h2><p class="dialog-lead">${
      nation.kind === 'legends'
        ? copy.catalogue.legends
        : 'The source list’s top five by source rating. Players are included regardless of whether they played ' +
          'in that year’s Olympiad. Explicitly inactive players are excluded when activity flags are available.'
    }</p><div class="source-roster">${
      nation.players
        .map((id) => {
          const p = playerById(id);
          return `<div><span>${p.rank}. ${playerName(p)}${catalogueTrait(p)}${
            nation.kind === 'legends'
              ? `<a href="${esc(p.source.url)}" target="_blank" rel="noopener">${
                esc(p.source.date)
              } source ↗</a>`
              : ''
          }</span><strong>${p.rawRating} <small>${
            p.estimated ? 'SOURCE ESTIMATE' : 'SOURCE FIDE'
          }</small><small>${p.rating} GAME · ${
            signed(p.eraAdjustment)
          } ERA</small></strong></div>`;
        })
        .join('')
    }</div><p class="dialog-lead">${
      nation.kind === 'legends'
        ? 'Source dates appear with each player.'
        : `List date: ${nation.source.date}.`
    } Published source ratings are preserved; the game column includes the era adjustment.</p>` +
      `<div class="rules-note">${
        nation.source.notes
          .map(
            (note) =>
              `<p>${esc(note)}</p>`,
          )
          .join('')
      }<a href="${
        esc(nation.source.url)
      }" target="_blank" rel="noopener">Open the rating source ↗</a></div>` +
      `<button class="primary-button" data-action="archive">Explore other years →</button>`,
  );
}
export function allTimeField() {
  modal(
    `<h2 id="dialog-title">${copy.catalogue.field}</h2>` +
      `<p class="dialog-lead">${copy.difficulty.fieldHelp(OPPONENTS.length)}</p>` +
      `<div class="archive-grid field-grid">${
        OPPONENTS.map(
          (team, i) =>
            `<button data-action="field-team" data-id="${esc(team.id)}"><span>${i + 1}. ${team.flag} ${
              esc(team.name)
            }</span><span>${team.rating} ELO</span></button>`,
        ).join('')
      }</div><div class="rules-note"><strong>${copy.catalogue.uniquePlayers}</strong>` +
      `<p>Players represent the federation of their highest era-balanced country edition, with the latest ` +
      `year breaking ties. Russia and the Soviet Union remain separate. A teams take their nation's ` +
      `strongest five; B teams take the next five and qualify on the same four-board average.</p>` +
      `<p>These are the best editions in our sourced snapshots. Lists sampled every two years can miss ` +
      `career peaks, and early country coverage is selective. ${
        esc(ERA_DISCLAIMER)
      } Legends collections are draft offers and remain outside this national field.</p></div>` +
      `<button class="primary-button" data-action="close">Back to the game →</button>`,
  );
}
export function allTimeTeam(id) {
  const team = opponentIndex.get(id);
  if (!team) return;
  const field = ui.state.tournament
    ? ui.state.phase === 'results'
      ? ui.state.tournament.teams
      : previewTeams(ui.state.tournament)
    : null;
  const active = field?.find((t) => t.id === id),
    historical=id.startsWith("historical:"),
    lineup = active?.lineup || team.players;
  modal(
    `<span class="section-number">${esc(historical?copy.difficulty.names[ui.state.difficulty]:copy.difficulty.names.grandmaster)} · ${esc(team.code)}</span><h2 id="dialog-title">${team.flag} ${
      esc(team.name)
    }</h2><p class="dialog-lead">${active?.rating ?? team.rating} Elo across ${
      active
        ? ui.state.phase === 'results'
          ? 'the final round’s'
          : 'the next round’s'
        : 'four'
    } starting boards. ${historical?copy.difficulty.historicalRoster:copy.difficulty.allTimeRoster}</p><div class="source-roster field-roster">${
        lineup
          .map((id, i) => {
            const p = playerById(id);
            return `<div><span>${i === 4 ? 'R' : i + 1}. ${playerName(p)}${
              active
                ? `${traitBadge(p, active.traits[id])}${profileMarkup(active.profiles[id], active.forms[id])}${
                  fatigueMarkup(active, id, i === 4)
                }`
                : catalogueTrait(p)
            }<button class="text-button" data-action="archive-country" data-id="${esc(p.nation)}">${
              playerOrigin(p)
            } ${p.year} source <span aria-hidden="true">↗</span><span class="sr-only">: ${
              esc(p.name)
            }</span></button></span><strong>${p.rating} <small>GAME ELO</small><small>${
              eraLine(p)
            }</small></strong></div>`;
          })
          .join('')
      }</div><button class="primary-button" data-action="field">All ${
        OPPONENTS.length
      } national teams →</button>`,
  );
}
