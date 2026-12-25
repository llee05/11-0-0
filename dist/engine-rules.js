// Saved rules identity and shared simulation constants.
import { TRAIT_RULESET } from './traits.js';
import { PROFILE_RULESET } from './player-profile.js';
import { RATING_RULESET } from './rating-rules.js';
export const ROUND_COUNT = 11;
export const SAVE_VERSION = 4;
export const SIMULATION_RULESET = 'olympiad-9';
export const ELO_SCALE = 320;
export const DRAFT_RULESET = 'competitive-draft-2';
export const RULES_VERSION =
  `${TRAIT_RULESET}/${PROFILE_RULESET}/${SIMULATION_RULESET}/${DRAFT_RULESET}/${RATING_RULESET}`;
// Released earlier identities whose active saves may continue under the current
// one: {rulesVersion, catalogueRelease, phases[, approval]}, phases drawn from
// 'draft' and 'tournament'. A listed save still carries forward only if it
// validates in full and, once rounds are played, the current rules replay them
// exactly (carryForward in engine-save.js). Results and ranked saves never carry
// forward. Add the previous identity here in the change that replaces it; if
// active saves would still retire, `approval` records the captain's decision.
// See docs/polish-pass-plan.md#save-compatibility.
export const SAVE_UPGRADES = Object.freeze([]);
