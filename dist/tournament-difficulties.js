// Selection only: every difficulty shares drafting, ratings and match rules.
// Country top fives come from the checksum-pinned FIDE/OlimpBase lists and
// affiliation-audited Chessmetrics snapshots in the SQL catalogue. No national
// affiliation is inferred for Legends. The 2700 cutoff applies only to drafting.
import {copy} from './content.js';
import {random} from './engine-random.js';
export const DIFFICULTIES = Object.freeze(['normal','master','grandmaster']);
export const PREVIOUS_OPPONENT_POLICY = 'historical-fields-1';
export const OPPONENT_POLICY = 'historical-fields-2';
export const validOpponentPolicy = value => [PREVIOUS_OPPONENT_POLICY,OPPONENT_POLICY].includes(value);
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
// Swiss allows two editions per federation; early round robin allows one.
// Previous fields retain their original two-edition registration limit.
// Normal draws strength-weighted editions from that same historical pool, with
// one roster per federation. Neither historical field repeats a person.
export function selectHistorical(pool, lookup, count, seed, difficulty, policy = OPPONENT_POLICY) {
  const usedCodes=new Map(),usedPeople=new Set(),chosen=[];
  // Eligibility only ever narrows, so each draw filters the previous draw's
  // candidates, in pool order. Each roster's people and weight are computed once.
  let remaining=null;
  const available=weight=>{
    remaining??=pool.map(team=>({team,people:team.players.map(id=>lookup(id).personId),weight:weight(team)}));
    return remaining=remaining.filter(({team,people})=>!usedCodes.has(team.code)&&people.every(id=>!usedPeople.has(id)));
  };
  const take=team=>{chosen.push(team);usedCodes.set(team.code,(usedCodes.get(team.code)??0)+1);for(const id of team.players)usedPeople.add(lookup(id).personId);};
  const rng=random(seed^0x4649454c), early=policy===OPPONENT_POLICY&&count===11;
  const editionLimit=early?1:2, weightScale=early?22:20;
  if(difficulty==='master') {
    for(const team of pool) {
      if((usedCodes.get(team.code)??0)<editionLimit&&team.players.every(id=>!usedPeople.has(lookup(id).personId)))take(team);
      if(chosen.length===count)break;
    }
  } else {
    // Strength-weighted sampling without replacement keeps strong historical
    // editions common while retaining positive weight for every complete list.
    // A rise of 20 points (Swiss) or 22 (round robin) in four-board mean
    // doubles an edition's selection weight. Previous fields retain 20.
    for(let i=0;i<count;i++) {
      const candidates=available(team=>2**((total(team,lookup)/4-2600)/weightScale));
      if(!candidates.length)break;
      let ticket=rng()*candidates.reduce((sum,{weight})=>sum+weight,0),chosenTeam=candidates.at(-1).team;
      for(let j=0;j<candidates.length;j++){ticket-=candidates[j].weight;if(ticket<0){chosenTeam=candidates[j].team;break;}}
      take(chosenTeam);
    }
  }
  if(chosen.length!==count)throw new Error(copy.difficulty.incompleteField);
  return rankRosters(chosen,lookup);
}
