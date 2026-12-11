// Rating, trait and rules guides, plus the current squad's profile reference.
import { playerName } from './player-biography.js';
import { copy } from './content.js';
import { ui } from './app-state.js';
import { modal } from './app-ui.js';
import {
  esc,
  count,
  rating,
  revealed,
  traitBadge,
  profileMarkup,
  fatigueMarkup,
  eraLine,
} from './app-markup.js';
import { CATALOGUE, PLAYERS, OPPONENTS, playerById } from './engine.js';
import { ERA_DISCLAIMER, ERA_ADJUSTMENT_CAP } from './rating-rules.js';
import { CAREER_PROFILES, TRAIT_BONUS_CAP, TRAITS, traitLabel } from './traits.js';
import { FATIGUE_ELO, FORM_ELO, SWINGS, STYLES } from './player-profile.js';
export function ratingGuide() {
  modal(
    `<h2 id="dialog-title">${copy.catalogue.ratings}</h2><p class="dialog-lead">${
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
export function traitsGuide() {
  modal(
    `<h2 id="dialog-title">${copy.catalogue.traits}</h2>` +
      `<p class="dialog-lead">${copy.catalogue.traitHelp}</p><div class="rules-note"><strong>${copy.catalogue.traitRolls}</strong><p>${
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
            `<article><strong>${playerName({...PLAYERS.find(e => e.personId === p.personId) || p, name: p.name})} <span>${esc(traitLabel(p.trait))}</span></strong><p>${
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
    `<h2 id="dialog-title">${copy.catalogue.profiles}</h2>` +
      `<div class="team-profiles">${
        ids
          .filter(Boolean)
          .map((id) => {
            const p = playerById(id),
              profile = ui.state.profiles[id];
            return `<article><strong>${playerName(p)}</strong><small>${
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
    `<h2 id="dialog-title">${copy.catalogue.rules}</h2>` +
      `<p class="dialog-lead">${copy.catalogue.rulesHelp}</p><ol class="rules-list"><li><span>01</span><div><strong>${copy.catalogue.draftStep}</strong>` +
      `<p>${copy.catalogue.draftRules}</p></div></li>` +
      `<li><span>02</span><div><strong>${copy.catalogue.lineupStep}</strong>` +
      `<p>Select an empty board before drafting. Click two filled slots to swap players. Active boards ` +
      `start in game-rating order. During the tournament, use Arrange boards to swap starters into any ` +
      `board. A substitute takes the exact board being rested.</p></div></li><li><span>03</span><div>` +
      `<strong>${copy.catalogue.tournamentStep}</strong><p>Play eleven rounds against the ${
        OPPONENTS.length
      } strongest all-time national A/B lineups in the catalogue. Your team completes the ${
        OPPONENTS.length + 1
      }-team field. A board win is 1 point, a draw ½. Win the four-board match for 2 match points, or draw ` +
      `it for 1. Similar scores are paired with no rematches.</p></div></li><li><span>04</span><div>` +
      `<strong>${copy.catalogue.reserveStep}</strong>` +
      `<p>Each game adds 9–13 fatigue load according to stamina. Load is capped at 100; every point above ` +
      `24 costs ${
        FATIGUE_ELO
      } ${copy.catalogue.reserveRules}</p></div></li></ol><div class="rules-note">` +
      `<strong>${copy.catalogue.traitRules}</strong>` +
      `<p>Famous players have sourced career-inspired traits. Other players roll an ability or no trait ` +
      `each time they appear in an offer; picks keep that roll for the game. Preview the next match to see ` +
      `abstract conditions and both sides’ effects before choosing your reserve. Trait numbers and ` +
      `tradeoffs are fictional balance rules.</p>` +
      `<button class="text-button" data-action="traits">Explore all player traits ↗</button></div>` +
      `<div class="rules-note"><strong>${copy.catalogue.simulation}</strong><p>${
        esc(ERA_DISCLAIMER)
      } Country-year rolls require at least one player with a source rating of ${CATALOGUE.minimumTopRating} or higher. Top-five selection ` +
      `uses source ratings and federation, independent of Olympiad participation. A ${
        OPPONENTS.length + 1
      }${copy.catalogue.simulationHelp}</p>` +
      `<a href="https://handbook.fide.com/files/handbook/Olympiad2024.pdf" target="_blank" ` +
      `rel="noopener">The real Olympiad format ↗</a></div>` +
      `<button class="primary-button" data-action="close">${copy.catalogue.closeRules} <span>→</span></button>`,
  );
}
