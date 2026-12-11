// Saved rules identity and shared simulation constants.
import { TRAIT_RULESET } from './traits.js';
import { PROFILE_RULESET } from './player-profile.js';
import { RATING_RULESET } from './rating-rules.js';
export const ROUND_COUNT = 11;
export const SAVE_VERSION = 4;
export const SIMULATION_RULESET = 'olympiad-8';
export const ELO_SCALE = 320;
export const DRAFT_RULESET = 'competitive-draft-1';
export const RULES_VERSION =
  `${TRAIT_RULESET}/${PROFILE_RULESET}/${SIMULATION_RULESET}/${DRAFT_RULESET}/${RATING_RULESET}`;
