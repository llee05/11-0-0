// Ranked decisions are replayed by this same adapter in the browser and Worker.
// The server supplies the seed and versions; submitted scores are never inputs.
import {initialState, createOffer, selectPlayer, random, startTournament, simulateRound,
  rotateReserve, setBoardOrder, rankedCandidates, applyRecommendedLineup, RULES_VERSION, CATALOGUE} from './engine.js';
import {OPPONENT_POLICY,DIFFICULTIES} from './tournament-difficulties.js';
import {formatById} from './tournament-formats.js';
export const RANKED_VERSION = 1;
export const MAX_RANKED_ACTIONS = 128;
const sameKeys=(value,keys)=>value && typeof value==='object' && !Array.isArray(value) &&
  Object.keys(value).length===keys.length && keys.every(key=>Object.hasOwn(value,key));
const slot=n=>Number.isInteger(n)&&n>=0&&n<5;
export function validRankedTicket(t) {
  return !!t && t.version===RANKED_VERSION && typeof t.id==='string' && /^[a-f0-9-]{36}$/.test(t.id) &&
    Number.isInteger(t.seed)&&t.seed>=0&&t.seed<=4294967295 && DIFFICULTIES.includes(t.difficulty) &&
    ['swiss','round-robin'].includes(t.format) && t.catalogueRelease===CATALOGUE.release &&
    t.rulesVersion===RULES_VERSION && t.opponentPolicy===OPPONENT_POLICY;
}
export function rankedState(ticket,mode='classic',teamName='The Dream Team') {
  if(!validRankedTicket(ticket)||!['classic','expert'].includes(mode)||typeof teamName!=='string'||teamName.length>30)
    throw new Error('Invalid ranked run.');
  return {...initialState(),mode,teamName,difficulty:ticket.difficulty,
    ...(ticket.format==='swiss'?{}:{format:ticket.format}),ranked:{...ticket,actions:[]}};
}
export function rankedAction(state,action) {
  const ranked=state.ranked;
  if(!validRankedTicket(ranked)||!Array.isArray(ranked.actions)||ranked.actions.length>=MAX_RANKED_ACTIONS)
    throw new Error('Invalid ranked run.');
  let next=state;
  if(sameKeys(action,['type'])&&['draw','reroll'].includes(action.type)) {
    if(state.phase!=='draft'||state.squad.every(Boolean)||
      (action.type==='draw'?!!state.offer:!state.offer||state.rerolls<1))throw new Error('Invalid draft decision.');
    const draws=ranked.actions.filter(a=>a.type==='draw'||a.type==='reroll').length;
    next={...state,offer:createOffer(state.squad,random(ranked.seed^Math.imul(draws+1,0x9e3779b1))),
      rerolls:state.rerolls-(action.type==='reroll'?1:0)};
  } else if(sameKeys(action,['type','id','slot'])&&action.type==='pick') {
    next=selectPlayer(state,action.id,action.slot);
    if(next===state)throw new Error('Invalid draft pick.');
  } else if(sameKeys(action,['type','a','b'])&&action.type==='swap') {
    if(state.phase!=='draft'||!slot(action.a)||!slot(action.b)||action.a===action.b)throw new Error('Invalid draft order.');
    const squad=[...state.squad];[squad[action.a],squad[action.b]]=[squad[action.b],squad[action.a]];
    next={...state,squad};
  } else if(sameKeys(action,['type'])&&action.type==='start') {
    if(state.phase!=='draft'||state.squad.some(id=>!id)||state.offer)throw new Error('Incomplete ranked draft.');
    next={...state,phase:'tournament',tournament:startTournament(state.squad,state.teamName,ranked.seed,
      state.traits,state.profiles,formatById(state.format).id,state.difficulty)};
  } else if(sameKeys(action,['type','lineup'])&&action.type==='play') {
    const order=action.lineup,t=state.tournament;
    if(state.phase!=='tournament'||!Array.isArray(order)||order.length!==5||new Set(order).size!==5||
      order.some(id=>!t.squad.includes(id)))throw new Error('Invalid ranked lineup.');
    let prepared=t;
    const reserve=t.squad.indexOf(order[4]);
    if(reserve<4)prepared=rotateReserve(prepared,reserve);
    prepared=setBoardOrder(prepared,order.slice(0,4));
    const tournament=simulateRound(prepared);
    next={...state,tournament,phase:tournament.round===11?'results':'tournament'};
  } else throw new Error('Unknown ranked decision.');
  return {...next,ranked:{...ranked,actions:[...ranked.actions,structuredClone(action)]}};
}
export function completeRankedDraft(state) {
  let next=state;
  for(let i=0;i<5;i++) {
    if(next.squad[i])continue;
    if(!next.offer)next=rankedAction(next,{type:'draw'});
    next=rankedAction(next,{type:'pick',id:rankedCandidates(next.offer,next.squad)[0],slot:i});
  }
  return next;
}
export function finishRankedRun(state) {
  let next=state.phase==='draft'?rankedAction(completeRankedDraft(state),{type:'start'}):state;
  while(next.phase==='tournament') {
    const advised=applyRecommendedLineup(next.tournament);
    next=rankedAction(next,{type:'play',lineup:advised.squad});
  }
  return next;
}
export function replayRankedRun(ticket,actions) {
  if(!Array.isArray(actions)||actions.length>MAX_RANKED_ACTIONS)throw new Error('Invalid ranked decisions.');
  const state=actions.reduce(rankedAction,rankedState(ticket));
  if(state.phase!=='results')throw new Error('Ranked run is incomplete.');
  return state;
}
