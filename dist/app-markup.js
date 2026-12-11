// Shared presentation helpers. Browser effects stay in app-ui.js.
import { ui } from './app-state.js';
import { careerProfile, traitById, traitLabel } from './traits.js';
import { ERA_DISCLAIMER } from './rating-rules.js';
import { FORM_ELO, styleById, formLabel, fixedProfile, profileFatigue } from './player-profile.js';
import { playerById } from './engine.js';
export const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c],
  );
export const icons = {
  arrow: '↗',
  spin:
    '<svg class="spin-icon" viewBox="0 0 16 16" width="1em" height="1em" fill="none" ' +
    'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ' +
    'aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9L14 2M14 6.5h-4.5V2"/></svg>',
  chevron: '→',
  check: '✓',
  close: '×',
  king: '♔',
  queen: '♕',
  rook: '♖',
  knight: '♘',
  bishop: '♗',
  pawn: '♙',
};
export const pieces = ['king', 'queen', 'rook', 'knight', 'pawn'];
export const label = (n) => (n === 0.5 ? '½' : String(n).replace('.5', '½'));
export const scoreLabel = (a, b) =>
  `${label(a)} – ${label(b)}`;
export const count = () => ui.state.squad.filter(Boolean).length;
export const revealed = () => ui.state.mode === 'classic' || ui.state.phase !== 'draft';
export const rating = (p) => (revealed() ? p.rating : '????');
export const offerPeriod = (n) => n.periodLabel || String(n.year);
export const playerOrigin = (p) => (p.offerKind === 'legends' ? 'Legends' : p.federation);
export function traitBadge(player, trait) {
  const fixed = player.traitInfo?.career ?? careerProfile(player),
    definition = traitById(trait);
  const symbol =
    trait === 'rook'
      ? '♜'
      : ['preparation', 'specialist', 'innovator', 'flexible'].includes(trait)
        ? '▤'
        : ['defender', 'prophylaxis', 'materialist', 'counterattacker'].includes(trait)
          ? '◇'
          : ['endgame', 'simplifier', 'grinder', 'positional', 'coordinator', 'exchange'].includes(
                trait,
              )
            ? '⊞'
            : ['practical', 'time-trouble'].includes(trait)
              ? '◷'
              : trait === null
                ? '—'
                : '♞';
  return `<span class="trait-badge ${fixed ? 'career-trait' : ''} ${
    trait === null ? 'no-trait' : ''
  }" title="${
    esc(player.traitInfo?.description || definition?.description || 'No match modifier.')
  }" data-trait="${esc(trait || 'none')}"><span class="trait-icon" aria-hidden="true">${
    symbol
  }</span><span>${fixed ? 'Career' : 'Rolled'} · ${
    esc(player.traitInfo?.name || traitLabel(trait))
  }</span></span>`;
}
export const signed = (n) =>
  `${n > 0 ? '+' : ''}${n}`;
export const sourceValue = (p) => p.rawRating ?? p.baseRating;
export const eraLine = (p) =>
  `${sourceValue(p)} source${
    p.eraAdjustment === undefined
      ? ''
      : ` · ${signed(p.eraAdjustment)} era`
  }`;
export function eraNotice() {
  return `<aside class="rating-notice"><strong>Era-balanced game ratings</strong><span>${
    esc(ERA_DISCLAIMER)
  }</span><button class="text-button" data-action="rating-guide">How ratings work ↗</button></aside>`;
}
export function profileMarkup(profile, form = profile.form, compact = false, formElo = FORM_ELO) {
  return `<span class="player-profile ${compact ? 'compact-profile' : ''}"><span class="style-chip">${
    esc(styleById(profile.style).name)
  }</span>${
    compact
      ? ''
      : `<span class="profile-levels">Stamina ${profile.stamina}/5 · Consistency ${
        profile.consistency
      }/5</span>`
  }${
    form === null
      ? ''
      : `<span class="form-chip ${form > 0 ? 'hot' : form < 0 ? 'cold' : ''}">${formLabel(form)} · ${
        signed(form * formElo)
      } Elo</span>`
  }</span>`;
}
export function catalogueTrait(player) {
  const fixed = careerProfile(player),
    profile = fixedProfile(player);
  return fixed
    ? `${traitBadge(player, fixed.trait)}${profileMarkup(profile, null)}`
    : '<span class="trait-pending">Trait and profile roll when drawn</span>';
}
export function fatigueMarkup(team, id, resting = false) {
  const load = team.loads[id],
    penalty = profileFatigue(team.traits[id], load);
  return `<span class="fatigue-status"><span>Fatigue load ${load}/100 · ${
    resting
      ? ui.state.phase === 'results'
        ? 'Rested last round'
        : 'Resting next round'
      : `−${penalty} Elo`
  }</span><meter class="fatigue-meter" min="0" max="100" low="25" high="65" optimum="0" value="${
    load
  }" aria-label="${esc(playerById(id).name)} fatigue load, ${load} of 100">${
    load
  }/100</meter></span>`;
}
export function boardReadout(p, collapsed = false, formElo = FORM_ELO) {
  const breakdown =
    `<small>LOAD ${p.fatigueLoad}/100 · ${p.streak} CONSECUTIVE ROUNDS</small><small>TRAIT ${
      signed(p.traitBonus)
    } · STYLE ${signed(p.styleBonus)}</small><small>FORM ${
      signed(p.formBonus)
    } · PERFORMANCE ${signed(p.performance)}</small>${
      p.drawShift
        ? `<small>DRAW CHANCE ${signed(Math.round(p.drawShift * 100))} POINTS</small>`
        : ''
    }${
      p.afterForm === undefined
        ? ''
        : `<small>FORM AFTER GAME: ${formLabel(p.afterForm)} · LOAD ${p.afterFatigue}/100</small>`
    }`;
  return `${traitBadge(p, p.trait)}${
    profileMarkup(p, p.form, false, formElo)
  }<small class="effective-rating"><b>${p.rating}</b> EFFECTIVE ELO</small><small>${
    esc(eraLine(p))
  } → ${p.baseRating} GAME · FATIGUE −${p.fatigue}</small>${
    collapsed
      ? `<details class="board-breakdown"><summary>Performance breakdown</summary>${
        breakdown
      }</details>`
      : breakdown
  }`;
}
