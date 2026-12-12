import {validDifficulty,difficultyId} from './tournament-difficulties.js';
// UTC dates and a fixed hash make daily challenges available without a server.
export const DAILY_VERSION = 1;
export function validDailyDate(date) {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
}
export const dailyDate = (now = new Date()) => now.toISOString().slice(0, 10);
export function dailySeed(date, difficulty) {
  if (!validDailyDate(date)||!validDifficulty(difficulty)) throw new Error('Invalid daily date.');
  let seed = 2166136261;
  // Preserve the original Grandmaster daily stream, including archived results.
  for (const ch of `11-0-0:daily:v1:${date}${difficultyId(difficulty)==='grandmaster'?'':`:${difficulty}`}`) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
  return seed >>> 0;
}
export const dailyOfferSeed = challenge => (challenge.seed ^ Math.imul(challenge.roll + 1, 0x9e3779b1)) >>> 0;
export const validChallenge = challenge => !!challenge && challenge.version === DAILY_VERSION &&
  validDailyDate(challenge.date) && challenge.seed === dailySeed(challenge.date,challenge.difficulty) &&
  Number.isInteger(challenge.roll) && challenge.roll >= 0 && challenge.roll <= 7;
