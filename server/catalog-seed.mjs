// Pure source selection, identity resolution and canonical seed assembly.
import identities from '../data/identity-links.json' with {type:'json'};
import legendObservations from '../data/legends-observations.json' with {type:'json'};
import {selectLegends,LEGENDS_POLICY} from './legends.mjs';
import {rankEquivalent,RATING_RULESET,ERA_ADJUSTMENT_CAP,ERA_DISCLAIMER} from '../dist/rating-rules.js';
export const LEGENDS_DATA=legendObservations;
export const NORMALIZATION = RATING_RULESET;
export const MINIMUM_TOP_RATING = 2700;
export const LEGACY_CATALOGUE_FORMAT = `country-year-v10-source-atleast${MINIMUM_TOP_RATING}-${LEGENDS_POLICY}-${RATING_RULESET}-balanced-alltime-3-field50-identities-${JSON.stringify(identities)}-legends-${JSON.stringify(legendObservations)}`;
export const CATALOGUE_FORMAT = `${LEGACY_CATALOGUE_FORMAT}-opponent-pool-1`;
export const EXCLUDED_FEDERATIONS = new Set(['FID']);
// The FIDE federation list publishes AHO without a label; OlimpBase names it
// Netherlands Antilles (https://www.olimpbase.org/2010/2010aho.html).
const historicNames = {AHO:['Netherlands Antilles',null],CSR:['Czechoslovakia',null],GDR:['East Germany',null],SCG:['Serbia and Montenegro',null],URS:['Soviet Union',null],YUG:['Yugoslavia',null]};
const aliases = {LIB:'LBN',ROM:'ROU',SIN:'SGP',TRI:'TTO'};
const canonicalName = name => name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const displayName = name => name.includes(',') ? name.split(',').slice(1).join(',').trim()+' '+name.split(',')[0].trim() : name;
const flagFor = iso => iso && /^[A-Z]{2}$/.test(iso) ? [...iso].map(c=>String.fromCodePoint(c.charCodeAt(0)+127397)).join('') : '⚑';
const identityByName=new Map(identities.links.flatMap(link=>link.names.map(name=>[canonicalName(name),link])));
function explicitIdentity(player){
  const link=identityByName.get(canonicalName(displayName(player.name)));
  if(!link||player.fideId&&!link.sourceIds.includes(String(player.fideId)))return null;
  return {personId:link.personId,fideId:link.personId.startsWith('fide:')?link.personId.slice(5):null};
}

export function buildSeed(dataset, federations, historic = null, legends = null, includeOpponents = false) {
  const reference = dataset.snapshots.find(s=>s.year===2026);
  if (!reference) throw new Error('The 2026 reference rating list is required.');
  const baseline = reference.reference.top100Median;
  const allPeriods = [...dataset.snapshots, ...(historic?.snapshots || [])];
  const sourceRows=[],periodRows=[],snapshotRows=[],editionRows=[],persons=new Map();
  // Link older records without FIDE IDs to uniquely named later identities.
  const nameIds=new Map();
  for(const s of allPeriods.filter(s=>s.year>=1994))for(const c of s.countries)for(const p of c.players){
    const explicit=explicitIdentity(p),fideId=explicit?explicit.fideId:p.fideId;
    if(!fideId)continue;
    const key=canonicalName(p.name),ids=nameIds.get(key)||new Set();ids.add(String(fideId));nameIds.set(key,ids);
  }
  for(const period of allPeriods){
    const sourceId=`${period.source.type}-${period.year}`;
    sourceRows.push({id:sourceId,kind:period.source.type,url:period.source.archiveUrl||period.source.url,list_date:period.source.listDate,sha256:period.source.archiveSha256,notes:JSON.stringify(period.source.notes||[])});
    const adjustment=0;
    periodRows.push({year:period.year,source_id:sourceId,reference_median:period.reference.top100Median,adjustment});
    for(const country of period.countries){
      if(EXCLUDED_FEDERATIONS.has(country.federation))continue;
      if(country.players.length!==5)throw new Error(`Incomplete top five: ${country.federation} ${period.year}`);
      if(!includeOpponents&&!country.players.some(player=>player.rawRating>=MINIMUM_TOP_RATING))continue;
      const fed=country.federation,info=federations[fed]||federations[aliases[fed]];
      const [countryName,iso]=historicNames[fed]||[info?.name||fed,info?.iso2?.toUpperCase()];
      const snapshotId=`${fed}-${period.year}`;
      snapshotRows.push({id:snapshotId,federation:fed,country_name:countryName,flag:flagFor(iso),year:period.year,listed_count:country.listedPlayerCount,kind:'country',period_label:null});
      let previous=Infinity;
      for(const [index,player] of country.players.entries()){
        if(!Number.isInteger(player.rawRating)||player.rawRating>previous||player.rank!==index+1)throw new Error(`Unordered ratings: ${snapshotId}`);
        previous=player.rawRating;
        const ids=nameIds.get(canonicalName(player.name));
        const explicit=explicitIdentity(player);
        const fideId=explicit?explicit.fideId:period.year>=1994?player.fideId:(ids?.size===1?[...ids][0]:null);
        const personId=explicit?.personId||player.personId||(fideId?`fide:${fideId}`:`historical:${canonicalName(player.name)}`);
        const linked=player.personId?persons.get(personId):null;
        persons.set(personId,{id:personId,fide_id:linked?.fide_id||(fideId?String(fideId):null),name:linked?.name||displayName(player.name)});
        editionRows.push({id:`${snapshotId}:${personId}`,snapshot_id:snapshotId,person_id:personId,rank:player.rank,raw_rating:player.rawRating,rating:rankEquivalent(player.rawRating,period.reference.top100Ratings,reference.reference.top100Ratings),title:player.title||null,edition_year:null,source_id:null});
      }
    }
  }
  const draftSnapshots=snapshotRows.filter(s=>editionRows.some(p=>p.snapshot_id===s.id&&p.raw_rating>=MINIMUM_TOP_RATING));
  const years=[...new Set(draftSnapshots.map(s=>s.year))].sort((a,b)=>b-a);
  if(legends){
    const groups=selectLegends(legends),sourcePeople=new Map(allPeriods.flatMap(s=>s.countries.flatMap(c=>c.players.filter(p=>p.sourcePlayerId).map(p=>[p.sourcePlayerId,p.personId||p.sourcePlayerId]))));
    const collectionId='legends-collection';
    sourceRows.push({id:collectionId,kind:'legends-collection',url:'http://www.chessmetrics.com/cm/CM2/HistoricalRatings.asp',list_date:'Before 1927',sha256:'783583e18915c5a357646cd9b12f68eb0eff5bb03046eb84f20715b9b2bd1f97',notes:JSON.stringify(['Fictional mixed-country collections, not historical national teams.','The forty strongest distinct observed Chessmetrics editions from January every two years, 1844–1926, plus June 1859. Sampling can miss stronger career editions.','Each player retains their actual source month. No period federation is inferred.'])});
    periodRows.push({year:1926,source_id:collectionId,reference_median:0,adjustment:0});
    const sources=new Set();
    for(const group of groups){
      snapshotRows.push({id:group.id,federation:group.code,country_name:group.name,flag:'✦',year:1926,listed_count:5,kind:'legends',period_label:'Before 1927'});
      group.players.forEach((p,i)=>{
        const personId=sourcePeople.get(p.sourcePlayerId)||p.sourcePlayerId,sourceId=`legends-${p.sourceMonth}`;
        if(!sources.has(sourceId)){
          sourceRows.push({id:sourceId,kind:'historical-estimate',url:p.source,list_date:p.sourceMonth+'-01',sha256:p.sha256,notes:JSON.stringify(['Chessmetrics retrospective estimate, not an official FIDE rating.','Selected for a mixed-country Legends collection; no national top-five or period federation is asserted.','Source coverage is selective; this is a best observed edition, not a proven career peak.'])});sources.add(sourceId);
        }
        if(!persons.has(personId))persons.set(personId,{id:personId,fide_id:null,name:p.name});
        const distribution=legends.find(list=>list.sourceSha256===p.sha256).players.map(row=>row.sourceRating);
        editionRows.push({id:`${group.id}:${personId}`,snapshot_id:group.id,person_id:personId,rank:i+1,raw_rating:p.rawRating,rating:rankEquivalent(p.rawRating,distribution,reference.reference.top100Ratings),title:null,edition_year:Number(p.sourceMonth.slice(0,4)),source_id:sourceId});
      });
    }
  }
  const requestedYears=[...Array.from({length:50},(_,i)=>2026-i*2),1927];
  const auditedYears=new Set(allPeriods.filter(p=>p.countries.some(c=>!EXCLUDED_FEDERATIONS.has(c.federation)&&c.players.length===5)).map(p=>p.year));
  return {sources:sourceRows,periods:periodRows,snapshots:snapshotRows,people:[...persons.values()],editions:editionRows,metadata:{schemaVersion:3,normalization:NORMALIZATION,ratingPolicy:{rules:RATING_RULESET,referenceDate:reference.source.listDate,cap:ERA_ADJUSTMENT_CAP,method:'Equal-world-rank interpolation, tied source ratings share the corresponding reference mean; preserve gaps beyond observed endpoints; round to whole points.',disclaimer:ERA_DISCLAIMER},minimumTopRating:MINIMUM_TOP_RATING,minimumTopRatingInclusive:true,referenceDate:reference.source.listDate,referenceMedian:baseline,selection:dataset.selection+` Only country-year snapshots with at least one source rating of ${MINIMUM_TOP_RATING} or higher are playable. Pre-FIDE snapshots use labelled Chessmetrics estimates and separately audited historical country affiliations.`,years,requestedYears,missingYears:requestedYears.filter(y=>!years.includes(y)),belowCutoffYears:requestedYears.filter(y=>auditedYears.has(y)&&!years.includes(y)),coverageNotes:[ERA_DISCLAIMER,'Game bases map each source list’s published ranks to January 2026, capped at ±150; source ratings and source-ranked country top fives remain unchanged.','Sparse Legends lists use only their published ranks; no top-100 distribution is invented.',`Country-year snapshots require at least one player with a source rating of ${MINIMUM_TOP_RATING} or higher; their complete top fives are retained.`,'Before 1971 there were no official FIDE ratings. Historical estimates are labelled separately.','Missing or incomplete country-year records are excluded; no Olympiad roster substitutions are made.','1972 uses the July list and 1974 uses May; other imported FIDE snapshots use January.','Early FIDE archives have incomplete activity flags and women’s coverage. See each source note.','FID represents unaffiliated players, so it is excluded from country rolls.']}};
}
