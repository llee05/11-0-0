// Selection only: every difficulty shares drafting, ratings and match rules.
// Country top fives come from the checksum-pinned FIDE/OlimpBase lists and
// affiliation-audited Chessmetrics snapshots in the SQL catalogue. No national
// affiliation is inferred for Legends. The 2700 cutoff applies only to drafting.
import {copy} from './content.js';
import {random} from './engine-random.js';
export const DIFFICULTIES = Object.freeze(['normal','master','grandmaster']);
export const OPPONENT_POLICY = 'historical-fields-1';
export const difficultyId = value => value === undefined ? 'grandmaster' : value;
export const validDifficulty = value => DIFFICULTIES.includes(difficultyId(value));
const total = (team, lookup) => team.players.slice(0,4).reduce((sum,id)=>sum+lookup(id).rating,0);
export const rankRosters = (teams, lookup) => [...teams].sort((a,b)=>total(b,lookup)-total(a,lookup)||a.id.localeCompare(b.id));
export function historicalRosters(nations, lookup) {
  return rankRosters(nations.filter(n=>n.kind==='country').map(n=>({
    id:`historical:${n.id}`,code:n.code,name:`${n.name} ${n.year}`,flag:n.flag,year:n.year,
    players:[...n.players].sort((a,b)=>lookup(b).rating-lookup(a).rating||a.localeCompare(b)),
  })),lookup);
}
// Master registers the strongest single-year top fives. Transfers
// cannot appear twice: stronger rosters register first and claim their people.
// At most two complete editions per federation keep the national field broad.
// Normal draws strength-weighted editions from that same historical pool, with
// one roster per federation. Neither historical field repeats a person.
export function selectHistorical(pool, lookup, count, seed, difficulty) {
  const usedCodes=new Map(),usedPeople=new Set(),chosen=[];
  const available=()=>pool.filter(team=>!usedCodes.has(team.code)&&team.players.every(id=>!usedPeople.has(lookup(id).personId)));
  const take=team=>{chosen.push(team);usedCodes.set(team.code,(usedCodes.get(team.code)??0)+1);for(const id of team.players)usedPeople.add(lookup(id).personId);};
  const rng=random(seed^0x4649454c);
  if(difficulty==='master') {
    for(const team of pool) {
      if((usedCodes.get(team.code)??0)<2&&team.players.every(id=>!usedPeople.has(lookup(id).personId)))take(team);
      if(chosen.length===count)break;
    }
  } else {
    // Strength-weighted sampling without replacement keeps strong historical
    // editions common while retaining positive weight for every complete list.
    // A 20-point rise in four-board mean doubles an edition's selection weight.
    for(let i=0;i<count;i++) {
      const candidates=available();
      if(!candidates.length)break;
      const weights=candidates.map(team=>2**((total(team,lookup)/4-2600)/20));
      let ticket=rng()*weights.reduce((sum,w)=>sum+w,0),chosenTeam=candidates.at(-1);
      for(let j=0;j<candidates.length;j++){ticket-=weights[j];if(ticket<0){chosenTeam=candidates[j];break;}}
      take(chosenTeam);
    }
  }
  if(chosen.length!==count)throw new Error(copy.difficulty.incompleteField);
  return rankRosters(chosen,lookup);
}
