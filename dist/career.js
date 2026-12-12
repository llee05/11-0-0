// Compact independent completion records. No game bonuses and no browser APIs.
import {validDifficulty,difficultyId} from './tournament-difficulties.js';
import {validRun} from './run-history.js';
import {validDailyDate,dailySeed} from './daily-challenge.js';
export const LEGACY_CAREER_KEY = '11-0-0:career:v1';
export const CAREER_KEY = '11-0-0:career:v2';
export const ACHIEVEMENTS = ['champion-swiss','champion-round-robin','perfect-match','upset','historic-squad','unbeaten'];
export const emptyCareer = () => ({version: 2, records: []});
export function achievementTriggers(run) {
  const awards = [];
  if (run.rank === 1) awards.push(`champion-${run.format ?? 'swiss'}`);
  if (run.summary.l === 0) awards.push('unbeaten');
  if (run.squad.every(player => player.year < 1972)) awards.push('historic-squad');
  if (run.rounds.some(({match:m}) => (m.a === 'YOU' ? m.points : 4 - m.points) === 4)) awards.push('perfect-match');
  if (run.rounds.some(({match:m}) => m.boards.some(board => {
    const own = m.a === 'YOU' ? board.a : board.b, other = m.a === 'YOU' ? board.b : board.a;
    return (m.a === 'YOU' ? board.score : 1 - board.score) === 1 && other.baseRating - own.baseRating >= 150;
  }))) awards.push('upset');
  return awards;
}
export function careerRecord(run) {
  if (!validRun(run)) throw new Error('Invalid completed report.');
  const scores = run.rounds.flatMap(({match:m}) => m.boards.map(b => m.a === 'YOU' ? b.score : 1 - b.score));
  return {id: run.id, completedAt: run.completedAt, format: run.format ?? 'swiss', difficulty: difficultyId(run.difficulty),
    seed: run.seed, rank: run.rank, teams: run.standings.length, summary: {...run.summary},
    boards: {w: scores.filter(s=>s===1).length, d: scores.filter(s=>s===0.5).length, l: scores.filter(s=>s===0).length},
    achievements: achievementTriggers(run), ...(run.daily ? {daily: {...run.daily}} : {})};
}
export function addCareerRecord(career, record) {
  if (career.records.some(r => r.id === record.id || record.daily && r.daily?.date === record.daily.date && difficultyId(r.difficulty) === difficultyId(record.difficulty))) return career;
  return {...career, records: [...career.records, structuredClone(record)]};
}
export function careerStats(career, difficulty = null) {
  const stats = {played: 0, won: 0, matches: {w:0,d:0,l:0}, boards: {w:0,d:0,l:0}, best: {}, achievements: {}};
  for (const r of career.records) {
    if(difficulty && difficultyId(r.difficulty)!==difficulty)continue;
    stats.played++;
    if (r.rank === 1) stats.won++;
    for (const key of ['w','d','l']) {stats.matches[key] += r.summary[key]; stats.boards[key] += r.boards[key];}
    const best = stats.best[r.format];
    if (!best || r.rank < best.rank || r.rank === best.rank && (r.summary.mp > best.summary.mp || r.summary.mp === best.summary.mp && r.summary.bp > best.summary.bp)) stats.best[r.format] = r;
    for (const id of r.achievements) stats.achievements[id] ??= r.completedAt;
  }
  return stats;
}
const integer = (n,max) => Number.isInteger(n) && n >= 0 && n <= max;
const half = (n,max) => Number.isFinite(n) && n >= 0 && n <= max && Number.isInteger(n*2);
function validRecord(r) {
  return r && validDifficulty(r.difficulty) && typeof r.id === 'string' && r.id.length > 0 && r.id.length < 200 &&
    typeof r.completedAt === 'string' && Number.isFinite(Date.parse(r.completedAt)) &&
    ['swiss','round-robin'].includes(r.format) && [12,32,50].includes(r.teams) && (r.format === 'round-robin' ? r.teams === 12 : r.teams !== 12) &&
    integer(r.seed,4294967295) && integer(r.rank,r.teams) && r.rank > 0 &&
    ['w','d','l'].every(k=>integer(r.summary?.[k],11) && integer(r.boards?.[k],44)) &&
    r.summary.w+r.summary.d+r.summary.l === 11 && r.summary.mp === 2*r.summary.w+r.summary.d &&
    r.boards.w+r.boards.d+r.boards.l === 44 && r.summary.bp === r.boards.w+r.boards.d/2 && half(r.summary.sb,968) &&
    Array.isArray(r.achievements) && new Set(r.achievements).size === r.achievements.length && r.achievements.every(id=>ACHIEVEMENTS.includes(id)) &&
    (r.daily === undefined || validDailyDate(r.daily?.date) && r.daily.seed === dailySeed(r.daily.date,r.daily.difficulty) && r.seed === r.daily.seed && r.format === 'swiss' && difficultyId(r.daily.difficulty) === difficultyId(r.difficulty));
}
export function parseCareer(raw) {
  if (raw === null) return emptyCareer();
  const career = JSON.parse(raw);
  if (![1,2].includes(career?.version) || !Array.isArray(career.records) || !career.records.every(validRecord) ||
    new Set(career.records.map(r=>r.id)).size !== career.records.length ||
    new Set(career.records.filter(r=>r.daily).map(r=>`${difficultyId(r.difficulty)}:${r.daily.date}`)).size !== career.records.filter(r=>r.daily).length) throw new Error('Invalid career records.');
  return {...career,version:2,records:career.records.map(r=>({...r,difficulty:difficultyId(r.difficulty)}))};
}
// Preserve unreadable data before replacement. A failed backup prevents writes.
export function readCareer(storage) {
  const raw = storage.getItem(CAREER_KEY) ?? storage.getItem(LEGACY_CAREER_KEY);
  try {return parseCareer(raw);} catch {
    storage.setItem(`${CAREER_KEY}:backup`, raw);
    return emptyCareer();
  }
}
export function writeCareer(storage, records) {
  const stored = readCareer(storage), next = records.reduce(addCareerRecord, stored);
  if (next !== stored || storage.getItem(CAREER_KEY)===null && stored.records.length) storage.setItem(CAREER_KEY, JSON.stringify(next));
  return next;
}
