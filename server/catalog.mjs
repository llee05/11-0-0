// Shared SQLite/D1 SQL operations; source assembly stays independent of SQL.
export {buildSeed,LEGENDS_DATA,NORMALIZATION,MINIMUM_TOP_RATING,CATALOGUE_FORMAT,EXCLUDED_FEDERATIONS} from './catalog-seed.mjs';
import {OPPONENT_COUNT} from '../dist/tournament-rules.js';
import {buildAllTimeTeams} from './all-time.mjs';
import {LEGENDS_POLICY} from './legends.mjs';

const tableNames={sources:'rating_sources',periods:'rating_periods',snapshots:'country_snapshots',people:'players',editions:'snapshot_players'};
export function seedStatements(seed, release){
  // A catalogue release is replaced atomically by the SQLite transaction/D1
  // batch. Upgrades must not retain stale top-five members or old ratings.
  const statements=['snapshot_players','country_snapshots','players','rating_periods','rating_sources'].map(table=>({sql:`DELETE FROM ${table}`,params:[]}));
  for(const [name,table] of Object.entries(tableNames)){
    const rows=seed[name];
    for(let i=0;i<rows.length;i+=500){
      const chunk=rows.slice(i,i+500),columns=Object.keys(chunk[0]);
      statements.push({sql:`INSERT OR IGNORE INTO ${table} (${columns.join(',')}) SELECT ${columns.map(c=>`json_extract(value, '$.${c}')`).join(',')} FROM json_each(?)`,params:[JSON.stringify(chunk)]});
    }
  }
  statements.push({sql:'INSERT INTO catalogue_metadata (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',params:['catalogue',JSON.stringify({...seed.metadata,release})]});
  return statements;
}

export async function readCatalogue(db){
  const meta=await db.first('SELECT value FROM catalogue_metadata WHERE key=?',['catalogue']);
  if(!meta)throw new Error('The rating catalogue has not been seeded.');
  const metadata=JSON.parse(meta.value);
  const sources=await db.all('SELECT * FROM rating_sources');
  const periods=await db.all('SELECT * FROM rating_periods');
  const snapshots=await db.all('SELECT * FROM country_snapshots ORDER BY year DESC, federation');
  const editions=await db.all('SELECT e.*,p.name,p.fide_id FROM snapshot_players e JOIN players p ON e.person_id=p.id ORDER BY e.snapshot_id,e.rank');
  const sourceMap=new Map(sources.map(s=>[s.id,{id:s.id,kind:s.kind,url:s.url,date:s.list_date,sha256:s.sha256,notes:JSON.parse(s.notes)}]));
  const periodMap=new Map(periods.map(p=>[p.year,p]));
  const allNations=snapshots.map(s=>({id:s.id,code:s.federation,name:s.country_name,flag:s.flag,year:s.year,kind:s.kind,periodLabel:s.period_label||String(s.year),listedCount:s.listed_count,adjustment:periodMap.get(s.year).adjustment,source:sourceMap.get(periodMap.get(s.year).source_id),players:[]}));
  const nationMap=new Map(allNations.map(n=>[n.id,n]));
  const allPlayers=editions.map(e=>{
    const nation=nationMap.get(e.snapshot_id);nation.players.push(e.id);
    const source=sourceMap.get(e.source_id)||nation.source;
    return {id:e.id,personId:e.person_id,fideId:e.fide_id,name:e.name,nation:nation.id,offerKind:nation.kind,federation:nation.kind==='legends'?null:nation.code,flag:nation.flag,year:e.edition_year??nation.year,source,rank:e.rank,rawRating:e.raw_rating,eraAdjustment:e.rating-e.raw_rating,rating:e.rating,estimated:source.kind==='historical-estimate',title:e.title};
  });
  if(allNations.some(n=>n.players.length!==5))throw new Error('The database contains an incomplete country snapshot.');
  // Draft membership remains source-based. The opponent pool retains every
  // complete sourced country top five, including lists below the draft cutoff.
  const playerMap=new Map(allPlayers.map(p=>[p.id,p]));
  const nations=allNations.filter(n=>n.kind==='legends'||n.players.some(id=>playerMap.get(id).rawRating>=metadata.minimumTopRating));
  const draftIds=new Set(nations.flatMap(n=>n.players));
  const players=allPlayers.filter(p=>draftIds.has(p.id));
  const legacyOpponents=buildAllTimeTeams(nations,players).slice(0,OPPONENT_COUNT);
  const opponents=buildAllTimeTeams(allNations,allPlayers).slice(0,OPPONENT_COUNT);
  const opponentPool={nations:allNations.filter(n=>n.kind==='country'),players:allPlayers.filter(p=>!draftIds.has(p.id))};
  return {metadata:{...metadata,snapshotCount:nations.length,playerCount:players.length,countryCount:new Set(nations.filter(n=>n.kind==='country').map(n=>n.code)).size,countrySnapshotCount:nations.filter(n=>n.kind==='country').length,legendCount:nations.filter(n=>n.kind==='legends').length,legendPolicy:LEGENDS_POLICY,earliestEditionYear:Math.min(...players.map(p=>p.year)),opponentPolicy:'Best observed era-balanced country edition per person; federation at that edition; latest year breaks ties. A team = first five, B = next five. Strongest 49 teams by four-board mean; Russia and Soviet Union separate.'},nations,players,opponents,legacyOpponents,opponentPool};
}
