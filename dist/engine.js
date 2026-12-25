// Stable public game API. Internal modules follow the dependency direction:
// catalogue/rules/random → board arithmetic → planning → fixtures → tournament.
// Drafting and save validation use those same rules; Quick Sim orchestrates them.
export {TEAM_COUNT} from './tournament-rules.js';
export {ROUND_COUNT,SAVE_VERSION,SIMULATION_RULESET,ELO_SCALE,DRAFT_RULESET,RULES_VERSION} from './engine-rules.js';
export {NATIONS,PLAYERS,OPPONENTS,CATALOGUE,configureCatalogue,nationById,playerById,average,sortBoards} from './engine-catalogue.js';
export {random,shuffle} from './engine-random.js';
export {canDraft,createOffer,offerWeight,draftValue,rankedCandidates,initialState,selectPlayer,completeDraft,drawOffer} from './engine-draft.js';
export {draftEstimates,conditionMix} from './engine-draft.js';
export {boardProbabilities,expectedMatchPoints} from './engine-match.js';
export {lineupExpectation,planLineup} from './engine-planning.js';
export {standings,pairTeams,roundFixtures} from './engine-fixtures.js';
export {startTournament,previewTeams,recommendedLineup,applyRecommendedLineup,previewRound,simulateRound,setBoardOrder,rotateReserve} from './engine-tournament.js';
export {validSave,restoreSave} from './engine-save.js';
import {ROUND_COUNT} from './engine-rules.js';
import {random} from './engine-random.js';
import {completeDraft} from './engine-draft.js';
import {startTournament,simulateRound,applyRecommendedLineup} from './engine-tournament.js';

// Quick Sim is the same full Olympiad, with drafting and rotations automated.
// Keep the caller's draft untouched until every round has completed.
export function quickSim(state,seed=Date.now()>>>0) {
  if(state.phase!=='draft')return state;
  const s=completeDraft(state,random(seed^0x5153494D));
  let tournament=startTournament(s.squad,s.teamName,seed,s.traits,s.profiles,s.format,s.difficulty??'grandmaster');
  while(tournament.round<ROUND_COUNT)tournament=simulateRound(applyRecommendedLineup(tournament));
  return {...s,phase:'results',tournament};
}
