// Optional save metadata and replay wire format, independent of the game engine.
import {DIFFICULTIES,OPPONENT_POLICY} from './tournament-difficulties.js';
export const RANKED_VERSION=1;
export const MAX_RANKED_ACTIONS=128;
export const validRankedTicketFor=(t,catalogueRelease,rulesVersion)=>!!t&&t.version===RANKED_VERSION&&
  typeof t.id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(t.id)&&
  Number.isInteger(t.seed)&&t.seed>=0&&t.seed<=4294967295&&DIFFICULTIES.includes(t.difficulty)&&
  ['swiss','round-robin'].includes(t.format)&&t.catalogueRelease===catalogueRelease&&
  t.rulesVersion===rulesVersion&&t.opponentPolicy===OPPONENT_POLICY;
const slot=n=>Number.isInteger(n)&&n>=0&&n<5;
const id=value=>typeof value==='string'&&value.length>0&&value.length<=256;
export function validRankedAction(action){
  if(!action||typeof action!=='object'||Array.isArray(action))return false;
  const fields={draw:['type'],reroll:['type'],pick:['type','id','slot'],swap:['type','a','b'],start:['type'],play:['type','lineup']}[action.type];
  if(!Array.isArray(fields)||Object.keys(action).length!==fields.length||!fields.every(key=>Object.hasOwn(action,key)))return false;
  if(action.type==='pick')return id(action.id)&&slot(action.slot);
  if(action.type==='swap')return slot(action.a)&&slot(action.b)&&action.a!==action.b;
  if(action.type==='play')return Array.isArray(action.lineup)&&action.lineup.length===5&&new Set(action.lineup).size===5&&action.lineup.every(id);
  return true;
}
export function validRankedSave(game){
  const r=game.ranked;if(r===undefined)return true;
  if(!validRankedTicketFor(r,game.catalogueRelease,game.rulesVersion)||r.difficulty!==game.difficulty||
    r.format!==(game.format??'swiss')||!Array.isArray(r.actions)||r.actions.length>MAX_RANKED_ACTIONS)return false;
  const plays=r.actions.filter(a=>a?.type==='play'),starts=r.actions.filter(a=>a?.type==='start');
  return r.actions.every(validRankedAction)&&
    (game.phase==='draft'?starts.length===0&&plays.length===0:starts.length===1&&plays.length===game.tournament?.round&&r.seed===game.tournament?.seed);
}
