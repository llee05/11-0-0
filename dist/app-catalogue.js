// Catalogue loading, player/source reference dialogs and game guides.
import {
  $,
  modal,
  esc,
  playerOrigin,
  signed,
  catalogueTrait,
  offerPeriod,
  traitBadge,
  profileMarkup,
  fatigueMarkup,
  eraLine,
  count,
  rating,
  revealed,
} from './app-ui.js';
import {
  configureCatalogue,
  PLAYERS,
  NATIONS,
  nationById,
  CATALOGUE,
  playerById,
  OPPONENTS,
  previewTeams,
} from './engine.js';
import { ERA_DISCLAIMER, ERA_ADJUSTMENT_CAP } from './rating-rules.js';
import { indexPeople, searchPeople } from './player-explorer.js';
import { ui } from './app-state.js';
import { CAREER_PROFILES, TRAIT_BONUS_CAP, TRAITS, traitLabel } from './traits.js';
import { FATIGUE_ELO, FORM_ELO, SWINGS, STYLES } from './player-profile.js';
export async function loadCatalogue() {
  $('#main').innerHTML =
    '<div class="content-wrap catalogue-loading" role="status">Opening the chess archive…</div>';
  try {
    const response = await (window.__cataloguePromise ||
      fetch(document.querySelector('meta[name="catalogue-url"]')?.content || '/api/catalog'));
    if (!response.ok) throw new Error('Catalogue unavailable');
    configureCatalogue(await response.json());
  } catch (error) {
    $('#main').innerHTML =
      '<div class="content-wrap catalogue-loading"><h1>The archive is taking a moment.</h1>' +
      '<p>Your saved game is still in this browser.</p><a class="primary-button" href="./">Try again</a>' +
      '</div>';
    throw error;
  }
}
export function ratingGuide() {
  modal(
    `<span class="section-number">RATINGS ACROSS THE ERAS</span>` +
      `<h2 id="dialog-title">A fairer fantasy field.</h2><p class="dialog-lead">${
        esc(ERA_DISCLAIMER)
      }</p><div class="rules-note"><strong>Source → Game → Effective</strong>` +
      `<p>The source rating is the original FIDE rating or labelled Chessmetrics estimate. The game rating ` +
      `maps an edition’s standing in its source list to the same rank in the fixed January 2026 list. Equal ` +
      `source ratings share the average reference value at their tied ranks. Changes are capped at ±${
        ERA_ADJUSTMENT_CAP
      } points and rounded to whole points.</p>` +
      `<p>Between observed ratings, the mapping interpolates. Beyond the observed range, it preserves the ` +
      `rating gap from the nearest endpoint. Short early lists use their published ranks only; missing ` +
      `lower-ranked players are not invented.</p>` +
      `<p>For example, Paul Morphy’s June 1859 source estimate is 2743. His era adjustment is +97, giving a ` +
      `game base of 2840. Match traits, style, form, daily performance and fatigue then produce his ` +
      `effective rating.</p><p>The same game bases govern drafting, board order, reserve planning, ` +
      `tournament seeding and the national opponent field for both sides. Country top fives follow source ` +
      `ratings. A country-year is playable only if at least one source rating is ${CATALOGUE.minimumTopRating} or higher. Classic and ` +
      `Expert still control draft rating visibility.</p></div>` +
      `<button class="primary-button" data-action="close">Back to the game →</button>`,
  );
}
let peopleIndex = null;
function people() {
  return (peopleIndex ??= indexPeople(PLAYERS, NATIONS));
}
export function playerExplorer() {
  const federations = [
    ...new Map(NATIONS.filter((n) => n.kind === 'country').map((n) => [n.code, n.name])).entries(),
  ].sort((a, b) => a[1].localeCompare(b[1]));
  modal(
    `<span class="section-number">THE PEOPLE IN THE ARCHIVE</span>` +
      `<h2 id="dialog-title">Find your chess history.</h2>` +
      `<p class="dialog-lead">Search players, country names or years. Canonical identities connect sampled ` +
      `editions while keeping namesakes separate.</p>
    <div class="explorer-filters"><div>` +
      `<label class="input-label" for="player-search">PLAYER, COUNTRY OR YEAR</label>` +
      `<input type="search" id="player-search" value="${
        esc(ui.explorerFilters.query)
      }" placeholder="Try Fischer, Soviet Union or 1972" autocomplete="off"></div>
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
            `<button data-action="player-history" data-id="${esc(p.id)}"><strong>${
              esc(p.name)
            }</strong><span>${Math.min(...p.editions.map((e) => e.year))}–${
              Math.max(...p.editions.map((e) => e.year))
            } · ${p.editions.length} sampled ${
              p.editions.length === 1 ? 'edition' : 'editions'
            } · ${
              [...new Set(p.editions.map((e) => playerOrigin(e)))].map(esc).join(', ')
            }</span><span aria-hidden="true">↗</span></button>`,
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
      }</h2><p class="dialog-lead">${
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
              `<tr><th scope="row">${esc(p.source.date)}</th><td>${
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
export function archive() {
  const years = CATALOGUE.requestedYears || CATALOGUE.years;
  modal(
    `<span class="section-number">THE CHESS ARCHIVE</span>` +
      `<h2 id="dialog-title">Countries. Years. Great players.</h2><p class="dialog-lead">${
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
      `<strong>Earlier history is still being verified.</strong><p>${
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
  const nation = nationById(id);
  if (!nation) return;
  modal(
    `<span class="section-number">${esc(nation.code)} / ${
      esc(offerPeriod(nation))
    }</span><h2 id="dialog-title">${nation.flag} ${esc(nation.name)} ${
      esc(offerPeriod(nation))
    }</h2><p class="dialog-lead">${
      nation.kind === 'legends'
        ? 'A fictional collection of five distinct pre-1927 greats, selected by their best observed source ' +
          'estimates. Players span countries and years; this is not a historical national team.'
        : 'The source list’s top five by source rating. Players are included regardless of whether they played ' +
          'in that year’s Olympiad. Explicitly inactive players are excluded when activity flags are available.'
    }</p><div class="source-roster">${
      nation.players
        .map((id) => {
          const p = playerById(id);
          return `<div><span>${p.rank}. ${esc(p.name)}${catalogueTrait(p)}${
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
    `<span class="section-number">THE ALL-TIME OLYMPIAD</span>` +
      `<h2 id="dialog-title">The strongest lineups.<br>Across the eras.</h2>` +
      `<p class="dialog-lead">Your squad faces these ${
        OPPONENTS.length
      } national A/B teams. Each roster combines five distinct players at their best recorded era-balanced ` +
      `country editions in this catalogue. Teams rank by the average of their four starting boards.</p>` +
      `<div class="archive-grid field-grid">${
        OPPONENTS.map(
          (team, i) =>
            `<button data-action="field-team" data-id="${esc(team.id)}"><span>${i + 1}. ${team.flag} ${
              esc(team.name)
            }</span><span>${team.rating} ELO</span></button>`,
        ).join('')
      }</div><div class="rules-note"><strong>One person. One opposing team.</strong>` +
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
  const team = OPPONENTS.find((t) => t.id === id);
  if (!team) return;
  const field = ui.state.tournament
    ? ui.state.phase === 'results'
      ? ui.state.tournament.teams
      : previewTeams(ui.state.tournament)
    : null;
  const active = field?.find((t) => t.id === id),
    lineup = active?.lineup || team.players;
  modal(
    `<span class="section-number">ALL-TIME ${esc(team.code)} / TEAM ${
      team.division
    }</span><h2 id="dialog-title">${team.flag} ${
      esc(team.name)
    }</h2><p class="dialog-lead">${active?.rating ?? team.rating} Elo across ${
      active
        ? ui.state.phase === 'results'
          ? 'the final round’s'
          : 'the next round’s'
        : 'four'
    } starting boards. Each player uses their strongest era-balanced country edition for this federation, ` +
      `after allocating each person to one nation.</p><div class="source-roster field-roster">${
        lineup
          .map((id, i) => {
            const p = playerById(id);
            return `<div><span>${i === 4 ? 'R' : i + 1}. ${esc(p.name)}${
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
export function traitsGuide() {
  modal(
    `<span class="section-number">STYLE MEETS STRATEGY</span>` +
      `<h2 id="dialog-title">More than a rating.</h2>` +
      `<p class="dialog-lead">25 abilities give different players a reason to make your five. Source ` +
      `ratings stay visible; era-balanced game bases and traits change match probabilities under abstract ` +
      `conditions. These are fictional game mechanics, not measured Elo advantages or claims about a ` +
      `player's weaknesses.</p><div class="rules-note"><strong>Career traits and surprises.</strong><p>${
        CAREER_PROFILES.length
      } curated players keep one sourced, career-inspired trait across all their year editions. Everyone ` +
      `else rolls a trait when drawn: 25% no trait, otherwise an equal chance of each ability. Rolled ` +
      `traits describe this game only. Your pick keeps its roll through reloads; a new offer can roll ` +
      `differently. Opponents roll once from the tournament seed and keep their abilities too.</p>` +
      `<p>Preview the next round before rotating. A lower-rated specialist can overtake a stronger player ` +
      `in favorable conditions. Both sides use the same effects and fatigue. Individual trait bonuses are ` +
      `capped at ${
        TRAIT_BONUS_CAP
      } per side. Style, form and daily performance appear separately. Draw changes are percentage points, ` +
      `bounded to keep probabilities valid; they change variance while preserving Elo expected score. No ` +
      `actual chess moves are simulated.</p></div><h3 class="career-heading">Stamina and readiness</h3>` +
      `<div class="profile-guide"><p>` +
      `<strong>Stamina 1–5:</strong> each game adds 14 − stamina fatigue load, capped at 100. Sitting out ` +
      `removes 30. Load above 24 costs ${
        FATIGUE_ELO
      } effective Elo per point; grinders lose half as much. Both sides use these rules. Rest only occurs ` +
      `when a round is played.</p><p><strong>Form:</strong> Cold to Hot (−2 to +2), worth ${
        FORM_ELO
      } Elo per level. Exceed the expected board score by more than 0.15 to gain a level; underperform it ` +
      `by more than 0.15 to lose one. Rest moves form toward neutral.</p><p>` +
      `<strong>Consistency 1–5:</strong> daily swing limits are ${
        SWINGS.slice(1)
          .map(
            (s) =>
              `±${s}`,
          )
          .join(', ')
      } Elo respectively. The preview shows the current round’s fixed performance. Opening previews or ` +
      `moving boards cannot reroll it.</p>` +
      `<p>Famous players have fixed game presets derived from their career archetype. Other players roll ` +
      `their profile with each offer. Everyone rolls starting form. Numerical stamina and consistency ` +
      `values are fictional balance choices, not measured personal qualities.</p></div>` +
      `<div class="style-guide">${
        STYLES.map(
          (style) =>
            `<article><h3>${esc(style.name)} style</h3><p>${esc(style.description)}</p></article>`,
        ).join('')
      }</div><h3 class="career-heading">Individual abilities</h3><div class="trait-guide">${
        TRAITS.map(
          (t) =>
            `<article><h3>${esc(t.name)}</h3><p>${esc(t.description)}</p></article>`,
        ).join('')
      }</div><h3 class="career-heading">Career-inspired traits</h3>` +
      `<p class="dialog-lead">One recurring aspect of each player's style, supported by a career profile, ` +
      `interview or analysis of multiple games. A career trait is a game interpretation of that ` +
      `evidence.</p><div class="career-list">${
        CAREER_PROFILES.map(
          (p) =>
            `<article><strong>${esc(p.name)} <span>${esc(traitLabel(p.trait))}</span></strong><p>${
              esc(p.reason)
            }</p><a href="${
              esc(p.source)
            }" target="_blank" rel="noopener">Read the source ↗</a></article>`,
        ).join('')
      }</div><button class="primary-button" data-action="close">Back to the game →</button>`,
  );
}
export function teamProfiles() {
  if (!count()) return;
  const t = ui.state.tournament,
    ids = t?.squad || ui.state.squad,
    own = t?.teams.find((team) => team.id === 'YOU');
  modal(
    `<span class="section-number">KNOW YOUR FIVE</span><h2 id="dialog-title">Team profiles.</h2>` +
      `<p class="dialog-lead">Compare styles, stamina, form and consistency before choosing your lineup. ` +
      `You manage the team and its reserve.</p><div class="team-profiles">${
        ids
          .filter(Boolean)
          .map((id) => {
            const p = playerById(id),
              profile = ui.state.profiles[id];
            return `<article><strong>${esc(p.name)}</strong><small>${
              ids[4] === id ? 'Reserve' : 'Active board'
            } · ${rating(p)} GAME ELO${
              revealed()
                ? ` · ${eraLine(p)}`
                : ''
            }</small>${traitBadge(p, ui.state.traits[id])}${
              profileMarkup(profile, own ? own.forms[id] : profile.form)
            }${own ? fatigueMarkup(own, id, ids[4] === id) : ''}</article>`;
          })
          .join('')
      }</div><button class="primary-button" data-action="close">Back to the game →</button>`,
  );
}
export function rules() {
  modal(
    `<span class="section-number">THE PLAYBOOK</span>` +
      `<h2 id="dialog-title">Five minds.<br>One perfect run.</h2>` +
      `<p class="dialog-lead">A fantasy team builder inspired by <a href="https://38-0-0.com/" ` +
      `target="_blank" rel="noopener">38–0–0</a>. Your challenge: win all eleven rounds. Choose Quick sim ` +
      `to keep your picks, auto-draft empty slots and play the full Olympiad with automatic reserve ` +
      `rotation.</p><ol class="rules-list"><li><span>01</span><div><strong>Spin. Choose. Repeat.</strong>` +
      `<p>Draw a country-year top five or a pre-1927 Legends collection and choose a player. People already ` +
      `drafted stay visible but cannot be picked again, even from a different year. Pick four active ` +
      `players and one reserve. Rolls favour stronger available leaders, with every qualifying country-year ` +
      `still possible. Two nation rerolls give you a second chance. Picks cannot be undone.</p></div></li>` +
      `<li><span>02</span><div><strong>Find your best four.</strong>` +
      `<p>Select an empty board before drafting. Click two filled slots to swap players. Active boards ` +
      `start in game-rating order. During the tournament, use Arrange boards to swap starters into any ` +
      `board. A substitute takes the exact board being rested.</p></div></li><li><span>03</span><div>` +
      `<strong>Take on the world.</strong><p>Play eleven rounds against the ${
        OPPONENTS.length
      } strongest all-time national A/B lineups in the catalogue. Your team completes the ${
        OPPONENTS.length + 1
      }-team field. A board win is 1 point, a draw ½. Win the four-board match for 2 match points, or draw ` +
      `it for 1. Similar scores are paired with no rematches.</p></div></li><li><span>04</span><div>` +
      `<strong>Keep something in reserve.</strong>` +
      `<p>Each game adds 9–13 fatigue load according to stamina. Load is capped at 100; every point above ` +
      `24 costs ${
        FATIGUE_ELO
      } effective Elo. Grinders lose half as much. Sitting out removes 30 load and moves form toward ` +
      `neutral. Opponents plan rotations up to three rounds ahead using traits, styles, match chances and ` +
      `recovery. Rotate manually, use the recommended lineup, or choose Auto-rotate &amp; finish to manage ` +
      `your reserve through the remaining rounds. You act as captain: choose the lineup, manage recovery ` +
      `and compare styles, form and consistency in the next-match preview. Higher Elo improves your ` +
      `chances, but guarantees nothing.</p></div></li></ol><div class="rules-note">` +
      `<strong>Play to their strengths.</strong>` +
      `<p>Famous players have sourced career-inspired traits. Other players roll an ability or no trait ` +
      `each time they appear in an offer; picks keep that roll for the game. Preview the next match to see ` +
      `abstract conditions and both sides’ effects before choosing your reserve. Trait numbers and ` +
      `tradeoffs are fictional balance rules.</p>` +
      `<button class="text-button" data-action="traits">Explore all player traits ↗</button></div>` +
      `<div class="rules-note"><strong>A fantasy, grounded in chess.</strong><p>${
        esc(ERA_DISCLAIMER)
      } Country-year rolls require at least one player with a source rating of ${CATALOGUE.minimumTopRating} or higher. Top-five selection ` +
      `uses source ratings and federation, independent of Olympiad participation. A ${
        OPPONENTS.length + 1
      }-team field, simplified Swiss pairings and simplified Sonneborn–Berger tiebreaks keep this prototype ` +
      `quick. No actual chess moves are played. Expert mode hides Elo during the draft; choose using ` +
      `playing styles, traits and your chess knowledge.</p>` +
      `<a href="https://handbook.fide.com/files/handbook/Olympiad2024.pdf" target="_blank" ` +
      `rel="noopener">The real Olympiad format ↗</a></div>` +
      `<button class="primary-button" data-action="close">Let's play <span>→</span></button>`,
  );
}
