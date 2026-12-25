import {copy} from './content.js';

// The head-to-head opponent can only take the match points we leave them.
// All other teams can earn two. Never promise a tiebreak before play.
export function finalRoundTarget(rows, opponentId) {
  const own = rows.find(team => team.id === 'YOU'), rivals = rows.filter(team => team !== own);
  const required = [0, 1, 2].find(points => rivals.every(team =>
    own.mp + points > team.mp + (team.id === opponentId ? 2 - points : 2)));
  return {required, perfect: own.w === 10, mp: own.mp, gap: rows[0].mp - own.mp};
}

export function finalRoundStakes({required, perfect, mp, gap}) {
  const notes = copy.tournament;
  const race = required !== undefined ? notes.guarantee[required] :
    gap > 2 ? notes.outOfReach(gap) : notes.chase(mp + 2);
  return perfect ? `${race} ${notes.tenWins}` : race;
}

// Read the recorded finish. The first unequal field explains a points tie.
export function titleDetails([winner, second]) {
  if (winner.id !== 'YOU') return null;
  const margin = winner.mp - second.mp;
  const breaker = margin ? null : ['sb', 'bp', 'seedingRating', 'id'].find(key => winner[key] !== second[key]);
  return {perfect: winner.w === 11, margin, runnerUp: second.name, breaker,
    first: winner[breaker], second: second[breaker]};
}

// The first board to take either side past two points in reveal order.
// If neither reaches that mark, the fourth board settles the draw.
export function decidingBoard(match, revealed = match.boards.length) {
  let points = 0;
  for (let i = 0; i < revealed; i++) {
    points += match.boards[i].score;
    if (points > 2 || i + 1 - points > 2 || i === 3) {
      const own = match.a === 'YOU' ? points : i + 1 - points;
      return {number: i + 1, result: own > 2 ? 'win' : own === 2 ? 'draw' : 'loss'};
    }
  }
  return null;
}

// Derive a report from archived scores, independently of the current catalogue.
// Forecast totals describe only the boards actually encountered on this Swiss path.
export function tournamentStory(run){
  const teams=new Map(run.standings.map(t=>[t.id,{id:t.id,name:t.name,flag:t.flag,seedingRating:t.seedingRating,mp:0,bp:0,history:[]}]));
  const players=run.squad.map(p=>({id:p.id,name:p.name,games:0,w:0,d:0,l:0,points:0,expected:0}));
  const byId=new Map(players.map(p=>[p.id,p]));
  const ranks=[];let upset=null,closest=null,beforeFinal=null;
  run.rounds.forEach((round,index)=>{
    for(const m of round.matches)for(const [id,other,points] of [[m.a,m.b,m.points],[m.b,m.a,4-m.points]]){
      const t=teams.get(id);t.mp+=points>2?2:points===2?1:0;t.bp+=points;t.history.push({other,points});
    }
    const rows=[...teams.values()].map(t=>({...t,sb:t.history.reduce((sum,h)=>sum+teams.get(h.other).mp*h.points,0)}))
      .sort((a,b)=>b.mp-a.mp||b.sb-a.sb||b.bp-a.bp||b.seedingRating-a.seedingRating||a.id.localeCompare(b.id));
    ranks.push({round:index+1,rank:rows.findIndex(t=>t.id==='YOU')+1,mp:teams.get('YOU').mp});
    if(index===run.rounds.length-2)beforeFinal=rows.map(({id,name,mp})=>({id,name,mp}));
    const m=round.match,us=m.a==='YOU',points=us?m.points:4-m.points,opponent=teams.get(us?m.b:m.a);
    if(!closest||Math.abs(points-2)<Math.abs(closest.points-2))closest={round:index+1,points,opponent:opponent.name};
    for(const [boardIndex,b] of m.boards.entries()){
      const own=us?b.a:b.b,other=us?b.b:b.a,score=us?b.score:1-b.score,p=byId.get(own.id);
      const win=us?b.probabilities?.win:b.probabilities?.loss,loss=us?b.probabilities?.loss:b.probabilities?.win,draw=b.probabilities?.draw;
      p.games++;p.points+=score;p[score===1?'w':score===0.5?'d':'l']++;
      // Old reports may omit probabilities. Do not invent historical forecasts.
      if(p.expected!==null&&Number.isFinite(win)&&Number.isFinite(draw))p.expected+=win+draw/2;else p.expected=null;
      if(score===1&&win<loss&&(!upset||win<upset.win))upset={round:index+1,board:boardIndex+1,player:own.name,opponent:other.name,win};
    }
  });
  players.sort((a,b)=>b.points-a.points||b.w-a.w||a.games-b.games||a.name.localeCompare(b.name));
  return {players,ranks,upset,closest,beforeFinal};
}

const userBoard=(match,board)=>{
  const us=match.a==='YOU';
  return {own:us?board.a:board.b,other:us?board.b:board.a,score:us?board.score:1-board.score,
    win:us?board.probabilities?.win:board.probabilities?.loss};
};

// Every narrow match's deciding board, in round order. A different result on
// that board would have changed the match points; wider margins are omitted.
export function decisiveBoards(run){
  return run.rounds.flatMap((round,index)=>{
    const m=round.match,points=m.a==='YOU'?m.points:4-m.points,decision=decidingBoard(m);
    if(!decision||Math.abs(points-2)>0.5)return [];
    const {own,other,score,win}=userBoard(m,m.boards[decision.number-1]);
    return [{round:index+1,board:decision.number,playerId:own.id,player:own.name,opponent:other.name,
      score,match:decision.result,points,win:Number.isFinite(win)?win:null,
      rested:index>0&&own.streak===0,specialist:own.traitBonus>0,trait:own.traitBonus}];
  });
}

// The board that secured first place in the final round, if it was not already
// secure. Perfect runs always name the board that completed the eleventh win.
export function clinchingBoard(run,story=tournamentStory(run)){
  const final=run.rounds.at(-1)?.match;
  if(run.rank!==1||!final||!story.beforeFinal)return null;
  const opponent=final.a==='YOU'?final.b:final.a,target=finalRoundTarget(story.beforeFinal,opponent);
  const decision=decidingBoard(final),points=final.a==='YOU'?final.points:4-final.points;
  const perfect=run.summary.w===run.rounds.length;
  if(!decision||decision.result==='loss'||(!perfect&&!target.required))return null;
  if(!perfect&&(points>2?2:points===2?1:0)<target.required)return null;
  const {own,other,score}=userBoard(final,final.boards[decision.number-1]);
  return {round:run.rounds.length,board:decision.number,playerId:own.id,player:own.name,opponent:other.name,score,perfect};
}

// Recorded facts for short post-tournament notes. Fatigue and trait values are
// the Elo modifiers stored on each board; no counterfactual results are invented.
export function tournamentReview(run,story=tournamentStory(run)){
  const review={specialist:{games:0,points:0,elo:0},fatigue:{games:0,elo:0,peak:null},
    returns:{games:0,points:0},full:[]};
  const games=new Map(run.squad.map(p=>[p.id,0]));
  run.rounds.forEach((round,index)=>{
    for(const board of round.match.boards){
      const {own,score}=userBoard(round.match,board);
      games.set(own.id,(games.get(own.id)??0)+1);
      if(own.traitBonus>0){review.specialist.games++;review.specialist.points+=score;review.specialist.elo+=own.traitBonus;}
      if(own.fatigue>0){
        review.fatigue.games++;review.fatigue.elo+=own.fatigue;
        if(!review.fatigue.peak||own.fatigue>review.fatigue.peak.fatigue)
          review.fatigue.peak={playerId:own.id,player:own.name,fatigue:own.fatigue,round:index+1};
      }
      if(index>0&&own.streak===0){review.returns.games++;review.returns.points+=score;}
    }
  });
  review.full=run.squad.filter(p=>games.get(p.id)===run.rounds.length).map(p=>({playerId:p.id,player:p.name,load:p.load}));
  const expected=story.players.every(p=>p.expected!==null)?story.players.reduce((sum,p)=>sum+p.expected,0):null;
  review.forecast=expected===null?null:{points:run.summary.bp,expected};
  review.decisive=decisiveBoards(run);
  review.clincher=clinchingBoard(run,story);
  return review;
}
